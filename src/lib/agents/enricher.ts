// AGENT ENRICHER (BB 29 · UI-ENRICH — nút "Nghiên cứu bổ sung" tại Cổng 2)
// 1 agent chạy TRỰC TIẾP theo lệnh TB (không chờ cron), đúng 5 năng lực TB yêu cầu:
//   1. AUDIT     — bài đúng khung số từ thiết lập chưa? · nội dung đủ chiều sâu
//                  chưa? · đủ tính hấp dẫn chưa? · cần bổ sung nội dung gì? · đã
//                  có ảnh minh hoạ chưa? (cơ khí: khung từ + ảnh + trích dẫn;
//                  LLM: chiều sâu + sức hút + nội dung thiếu)
//   2. COLLECT   — thu thập nguồn BỔ SUNG từ GraphRAG 2 tầng (nguồn mới nhập từ
//                  lần viết trước, trust ≥ 0.5, chưa từng được trích trong bài)
//   3. REWRITE   — viết lại bài HOÀN THIỆN: giữ cấu trúc + trích dẫn cũ đúng số
//                  hiệu, bổ sung phân tích/nội dung thiếu bằng nguồn mới đánh số
//                  tiếp — KHÔNG viết từ đầu, KHÔNG bịa nguồn
//   4. ILLUSTRATE— sinh ảnh minh hoạ nếu bài chưa có ảnh (best-effort, BB 28)
//   5. VERIFY    — fact-check cơ khí + hội đồng chấm mù chấm LẠI bản mới
//                    (xoá điểm cũ — thẻ Cổng 2 luôn hiển thị đúng bản đang duyệt)
// Nguyên tắc an toàn:
//   · Bài GIỮ NGUYÊN vị trí Cổng 2 (pending_gate2) — enrich không thay quyền
//     phán quyết của TB; bài rời Cổng 2 giữa chừng → dừng ngay, không sửa.
//   · Mọi bước chạy qua step machine (job + steps + idempotent key) — TB theo
//     dõi từng bước trong dialog; chạy nền nên đóng dialog không làm dừng agent.
//   · Trần LLM charter vẫn tính đủ (chargeLlm trong llm/llmJson) — công bằng.
//   · Sau khi bài ĐÃ viết lại xong, các bước phụ (ảnh/factcheck/review) là
//     best-effort: lỗi phụ không được làm mất báo cáo hay đánh hỏng cả lượt.
import { db } from "../db"
import type { Article, Project } from "@prisma/client"
import { makeRunner, type StepRunner } from "../pipeline/machine"
import { collectSources, type RetrievedSource } from "./researcher"
import { factCheckArticle } from "./factcheck"
import { illustrateArticle } from "./illustrator"
import { editorialReview } from "./reviewers"
import { llm, llmJson, logAgentRun, parseJsonLoose } from "./llm"
import { checkLength, hasVietnamese, LENGTH_TOLERANCE, tierGuideText } from "../standards"
import { effectiveWriterSettings, sectionAngles } from "../article-settings"
import { embedOne, serializeEmbed } from "../embed"
import { pubYear } from "../utils"
import { countWords } from "./writer"
import { uuidv4 } from "../ids"
import type { EnrichAuditDTO, EnrichEditDTO, EnrichReportDTO } from "../types"

const IMG_LINE_RE = /!\[[^\]]*\]\(\/images\/articles\//g
const ENRICH_PREFIX = (articleId: string) => `enrich:${articleId}:`

// ── Job helpers (route dùng) ─────────────────────────────────────────────────

// Có lượt enrich nào đang chạy THẬT cho bài này? (step running >10' = zombie — cho phép lượt mới)
export async function findRunningEnrichJob(articleId: string): Promise<string | null> {
  const jobs = await db.job.findMany({
    where: { jobType: "enrich", status: "running" },
    include: { steps: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  for (const j of jobs) {
    const mine = j.steps.some((s) => s.idempotentKey.startsWith(ENRICH_PREFIX(articleId)))
    if (!mine) continue
    const staleStep = j.steps.some(
      (s) => s.status === "running" && s.startedAt && Date.now() - s.startedAt.getTime() > 10 * 60 * 1000,
    )
    if (staleStep) continue // process chết giữa chừng — cho phép tạo job mới
    return j.id
  }
  return null
}

// Job enrich GẦN NHẤT của bài (GET không kèm jobId → tự tìm)
export async function latestEnrichJobId(articleId: string): Promise<string | null> {
  const step = await db.jobStep.findFirst({
    where: { idempotentKey: { startsWith: ENRICH_PREFIX(articleId) } },
    orderBy: { startedAt: "desc" },
  })
  return step?.jobId ?? null
}

// ── Entry: chạy trọn lượt enrich dưới 1 job (route fire-and-forget) ──────────
// runEnrich tự failJob khi lỗi hệ thống — caller chỉ cần .catch(() => {}) bảo hiểm.
export async function runEnrich(jobId: string, articleId: string): Promise<void> {
  const runner = await makeRunner(jobId, "enrich")
  const stamp = Date.now().toString(36) // mỗi lượt 1 bộ key mới — bấm lại được nhiều lần
  const key = (step: string) => `${ENRICH_PREFIX(articleId)}${stamp}:${step}`
  try {
    const article = await db.article.findUnique({ where: { id: articleId }, include: { project: true } })
    if (!article || !article.contentMd) throw new Error("Không tìm thấy bài hoặc bài chưa có nội dung")
    const project = article.project
    if (!project) throw new Error("Bài không gắn đề tài — enrich cần charter để thu thập nguồn")
    const eff = effectiveWriterSettings(article.settings)

    // 1) AUDIT — kiểm tra 5 tiêu chí (cơ khí + LLM)
    await runner.setProgress(`enrich ${project.code}: kiểm tra bài…`)
    const audited = await runner.runStep("enrich:audit", key("audit"), () => auditArticle(article, project, eff))
    if (!audited.result) throw new Error(`audit skip: ${audited.skipReason}`)
    const audit = audited.result as unknown as EnrichAuditDTO
    const plan = buildPlan(audit)

    let edit: EnrichEditDTO | null = null
    let illustration: EnrichReportDTO["illustration"] = null
    let factcheck: EnrichReportDTO["factcheck"] = null
    let review: EnrichReportDTO["review"] = null
    const warnings: string[] = []
    let aborted: string | null = null

    // 2+3) COLLECT + REWRITE — chỉ khi audit thấy cần chỉnh sửa
    if (audit.needsRewrite) {
      await runner.setProgress(`enrich ${project.code}: thu thập nguồn bổ sung…`)
      const collected = await runner.runStep("enrich:collect", key("collect"), () =>
        collectFreshSources(articleId, project, eff),
      )
      if (!collected.result) throw new Error(`collect skip: ${collected.skipReason}`)
      const fresh = ((collected.result as unknown as { sources: RetrievedSource[] }).sources ?? [])
      if (fresh.length === 0) {
        warnings.push("Kho chưa có nguồn mới ngoài các nguồn đã trích — viết lại với các nguồn hiện có.")
      }

      await runner.setProgress(`enrich ${project.code}: viết lại bài…`)
      const rewritten = await runner.runStep("enrich:rewrite", key("rewrite"), () =>
        rewriteArticle(article, fresh, audit, eff, project),
      )
      if (!rewritten.result) throw new Error(`rewrite skip: ${rewritten.skipReason}`)
      edit = rewritten.result as unknown as EnrichEditDTO
      if (edit.aborted) {
        aborted = edit.aborted
      } else if (edit.rewritten) {
        if (edit.viLeak) {
          warnings.push("Phát hiện ký tự tiếng Việt lẫn trong bản EN sau khi viết lại — đọc lại bài, có thể bấm Nghiên cứu bổ sung lần nữa.")
        }
        if (edit.lengthVerdict !== "ok") {
          warnings.push(
            `Sau viết lại số từ vẫn ${edit.lengthVerdict === "short" ? "NGẮN" : "DÀI"} hơn khung ` +
              `(${edit.wordAfter.toLocaleString("vi-VN")} từ, khung ${edit.frameMin.toLocaleString("vi-VN")}–${edit.frameMax.toLocaleString("vi-VN")}).`,
          )
        }
      }
    }

    // 4) ILLUSTRATE — kiểm tra trên nội dung MỚI (viết lại bắt buộc giữ ảnh cũ)
    if (!aborted) {
      const cur = await db.article.findUnique({ where: { id: articleId }, select: { status: true, contentMd: true } })
      if (cur && cur.status !== "pending_gate2") {
        aborted = "Bài đã rời Cổng 2 trong lúc chạy (TB đã phán quyết?) — dừng, không sửa gì thêm."
      } else if (cur && !IMG_LINE_RE.test(cur.contentMd ?? "")) {
        await runner.setProgress(`enrich ${project.code}: sinh ảnh minh hoạ…`)
        const illus = await softStep(runner, "enrich:illustrate", key("illustrate"), async () => {
          const r = await illustrateArticle(articleId)
          return { planned: r.planned, embedded: r.embedded, dropped: r.dropped, skipped: r.skipped } as Record<string, unknown>
        })
        if (illus && typeof illus.error === "string") {
          warnings.push(`Ảnh minh hoạ lỗi (bài vẫn đã hoàn thiện): ${illus.error}`)
        } else if (illus) {
          illustration = illus as unknown as NonNullable<EnrichReportDTO["illustration"]>
          if (illustration && (illustration.embedded ?? 0) === 0) {
            warnings.push("Không ảnh nào qua QA — bài đăng không có ảnh minh hoạ, có thể bấm lại sau.")
          }
        }
      }
    }

    // 5) VERIFY — fact-check cơ khí + hội đồng chấm mù chấm LẠI bản mới
    if (!aborted && edit?.rewritten) {
      await runner.setProgress(`enrich ${project.code}: kiểm chứng trích dẫn…`)
      const fc = await softStep(runner, "enrich:factcheck", key("factcheck"), async () => {
        const r = await factCheckArticle(articleId)
        return { failed: r.failed, warned: r.warned, clean: r.clean } as Record<string, unknown>
      })
      if (fc && typeof fc.error === "string") {
        warnings.push(`Kiểm chứng trích dẫn lỗi: ${fc.error}`)
      } else if (fc) {
        factcheck = fc as unknown as NonNullable<EnrichReportDTO["factcheck"]>
        if (factcheck.failed > 0) {
          warnings.push(`Kiểm chứng còn ${factcheck.failed} trích dẫn LỖI — xem đối chiếu claim→DOI trên thẻ bài trước khi duyệt.`)
        }
      }

      await runner.setProgress(`enrich ${project.code}: hội đồng chấm lại…`)
      const rv = await softStep(runner, "enrich:review", key("review"), async () => {
        const r = await editorialReview(articleId)
        return {
          avg: r.avg,
          pass: r.pass,
          passCount: r.reviews.filter((x) => x.verdict).length,
          total: r.reviews.length,
        } as Record<string, unknown>
      })
      if (rv && typeof rv.error === "string") {
        warnings.push(`Hội đồng chấm lại lỗi (điểm cũ đã bị thay): ${rv.error}`)
      } else if (rv) {
        review = rv as unknown as NonNullable<EnrichReportDTO["review"]>
      }
    }

    // 6) REPORT — ghép báo cáo tổng, lưu vào output của step (GET poll đọc được)
    await runner.setProgress(`enrich ${project.code}: hoàn tất…`)
    await runner.runStep("enrich:report", key("report"), async () => {
      const report: EnrichReportDTO = { audit, plan, edit, illustration, factcheck, review, warnings, aborted }
      await logAgentRun({
        agentRole: "enricher",
        action: "enrich_article",
        projectId: project.id,
        resultSummary: enrichSummary(report, project.code),
      })
      return report as unknown as Record<string, unknown>
    })
    await runner.finishJob({ articleId, aborted: aborted ?? null })
  } catch (e) {
    await runner.failJob((e as Error).message)
  }
}

// Bước best-effort: lỗi phụ sau khi bài đã sửa xong → trả {error} thay vì đánh hỏng cả lượt
async function softStep(
  runner: StepRunner,
  name: string,
  k: string,
  fn: () => Promise<Record<string, unknown>>,
): Promise<Record<string, unknown> | null> {
  try {
    const r = await runner.runStep(name, k, fn)
    return r.result
  } catch (e) {
    return { error: (e as Error).message.slice(0, 200) }
  }
}

// ── Bước 1: AUDIT ────────────────────────────────────────────────────────────

function clampScore(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null
  return Math.max(0, Math.min(10, Math.round(v * 10) / 10))
}

function strArr(v: unknown, cap: number): string[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim().slice(0, 300))
    .slice(0, cap)
}

async function auditArticle(
  article: Article,
  project: Project,
  eff: ReturnType<typeof effectiveWriterSettings>,
): Promise<Record<string, unknown>> {
  const contentMd = article.contentMd ?? ""
  const tier = article.tier || "quick"
  const wordCount = countWords(contentMd)
  const lengthCheck = checkLength(wordCount, tier, eff.lengthOverride)
  const imageCount = (contentMd.match(IMG_LINE_RE) || []).length
  const imageQuota = tier === "deep" ? 3 : 1 // BB 28: quick 1 cover · deep cover + 2 section
  const links = await db.articleSource.findMany({ where: { articleId: article.id }, select: { citationNo: true } })
  const citationCount = new Set(links.map((l) => l.citationNo)).size

  const questions =
    eff.questions.length > 0
      ? eff.questions
      : ((project.researchQuestions as { q: string }[]) || []).map((r) => r.q)

  // Phần LLM: chiều sâu · sức hút · nội dung thiếu (phần cơ khí đã có sẵn trên)
  const out = await llmJson<{
    depth?: { score?: unknown; issues?: unknown }
    engagement?: { score?: unknown; issues?: unknown }
    missingContent?: unknown
    summary?: unknown
  }>({
    projectId: project.id,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là ENRICHER của The Source — biên tập nghiên cứu kiểm định bài TRƯỚC khi Tổng biên tập phán quyết tại Cổng 2. " +
          "Đánh giá 3 khía cạnh, THẬM NHĨM như biên tập chuyên nghiệp:\n" +
          "1) ĐỘ SÂU (0–10): mỗi section có phân tích CƠ CHẾ vì sao / đi sâu vào điểm nhấn, hay chỉ liệt kê sự kiện suông? Có đối chiếu nhiều góc nhìn, nêu điểm bất đồng trong văn liệu? Có triển vọng + tính ứng dụng + giới hạn? Có nêu tên dataset, cỡ mẫu/metric, loại bằng chứng?\n" +
          "2) SỨC HÚT (0–10): mở bài nêu rõ VẤN ĐỀ thật và tại sao người đọc thông minh nên quan tâm? Câu văn sống, đa dạng cấu trúc, không sáo rỗng/slop? Kết bài có chiều sâu, không kết vội?\n" +
          "3) NỘI DUNG THIẾU: liệt kê những nội dung QUAN TRỌNG còn thiếu để trả lời trọn câu hỏi nghiên cứu — chỉ thứ thật sự thiếu, KHÔNG nêu thứ nice-to-have.\n" +
          'Trả JSON nén 1 dòng, không code fence: {"depth":{"score":x,"issues":["..."]},"engagement":{"score":y,"issues":["..."]},"missingContent":["..."],"summary":"2–3 câu tổng kết tiếng Việt"}',
      },
      {
        role: "user",
        content:
          `Tiêu đề: ${article.title}\nTier: ${tier} — khung số từ yêu cầu ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")} từ (hiện ${wordCount.toLocaleString("vi-VN")} từ)\n` +
          `Ảnh minh hoạ hiện có: ${imageCount}\nSố trích dẫn: ${citationCount}\n` +
          `Câu hỏi nghiên cứu bài phải trả lời trọn:\n${questions.map((q) => `- ${q}`).join("\n")}\n\n` +
          `=== BÀI ===\n${contentMd}`,
      },
    ],
  })

  const depthScore = clampScore(out.depth?.score)
  const engagementScore = clampScore(out.engagement?.score)
  const depthIssues = strArr(out.depth?.issues, 6)
  const engagementIssues = strArr(out.engagement?.issues, 6)
  const missingContent = strArr(out.missingContent, 4)
  const summary = typeof out.summary === "string" ? out.summary.trim().slice(0, 600) : ""

  // Quyết định cần viết lại: độ dài lệch quá sai số cho phép (chuẩn finishArticleChain)
  // + chiều sâu/sức hút dưới 7.5 (bài lên Cổng 2 đã ≥8 trung bình — chỉ can thiệp
  // khi có điểm yếu rõ) + thiếu nội dung quan trọng nào đó
  const tooShort = lengthCheck.verdict === "short" && lengthCheck.ratio < 1 - LENGTH_TOLERANCE
  const tooLong = lengthCheck.verdict === "long" && lengthCheck.ratio > 1 + LENGTH_TOLERANCE * 2
  const reasons: string[] = []
  if (tooShort || tooLong) {
    reasons.push(
      `độ dài ${wordCount.toLocaleString("vi-VN")} từ lệch khung ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")}`,
    )
  }
  if (depthScore != null && depthScore < 7.5) {
    reasons.push(`chiều sâu phân tích ${depthScore}/10${depthIssues[0] ? `: ${depthIssues[0]}` : ""}`)
  }
  if (engagementScore != null && engagementScore < 7.5) {
    reasons.push(`tính hấp dẫn ${engagementScore}/10${engagementIssues[0] ? `: ${engagementIssues[0]}` : ""}`)
  }
  if (missingContent.length > 0) reasons.push(`thiếu nội dung quan trọng (${missingContent.length} mục)`)

  const audit: EnrichAuditDTO = {
    wordCount,
    frameMin: lengthCheck.min,
    frameMax: lengthCheck.max,
    lengthVerdict: lengthCheck.verdict,
    imageCount,
    imageQuota,
    citationCount,
    depthScore,
    engagementScore,
    depthIssues,
    engagementIssues,
    missingContent,
    summary,
    needsRewrite: reasons.length > 0,
    needsIllustration: imageCount === 0,
    reasons,
  }
  await logAgentRun({
    agentRole: "enricher",
    action: "audit",
    projectId: project.id,
    resultSummary:
      `Kiểm tra "${article.title}": ${wordCount.toLocaleString("vi-VN")} từ ` +
      `(${lengthCheck.verdict === "ok" ? "đúng khung" : lengthCheck.verdict === "short" ? "ngắn" : "dài"}), ` +
      `chiều sâu ${depthScore ?? "?"}/10, hấp dẫn ${engagementScore ?? "?"}/10, ${imageCount} ảnh` +
      `${audit.needsRewrite ? ` → cần chỉnh sửa (${reasons.length} lý do)` : " → đạt"}`,
  })
  return audit as unknown as Record<string, unknown>
}

// Kế hoạch chỉnh sửa — agent quyết định sẽ sửa những gì (hiển thị trong dialog)
function buildPlan(audit: EnrichAuditDTO): string[] {
  const plan: string[] = []
  if (audit.needsRewrite) {
    for (const m of audit.missingContent.slice(0, 3)) plan.push(`Bổ sung nội dung: ${m}`)
    if (audit.depthScore != null && audit.depthScore < 7.5) {
      plan.push(`Đào sâu phân tích cơ chế — hiện ${audit.depthScore}/10`)
    }
    if (audit.engagementScore != null && audit.engagementScore < 7.5) {
      plan.push(`Tăng tính hấp dẫn (hook thật, câu văn sống) — hiện ${audit.engagementScore}/10`)
    }
    if (audit.lengthVerdict !== "ok") {
      plan.push(
        `Đưa số từ về khung ${audit.frameMin.toLocaleString("vi-VN")}–${audit.frameMax.toLocaleString("vi-VN")} (hiện ${audit.wordCount.toLocaleString("vi-VN")})`,
      )
    }
    plan.push("Viết lại giữ cấu trúc + trích dẫn cũ, dùng nguồn bổ sung đánh số tiếp")
    plan.push("Kiểm chứng trích dẫn cơ khí + hội đồng chấm mù chấm lại bản mới")
  }
  if (audit.needsIllustration) plan.push("Sinh ảnh minh hoạ (bài chưa có ảnh)")
  if (plan.length === 0) plan.push("Không cần chỉnh sửa — bài đạt đủ tiêu chí kiểm tra.")
  return plan
}

// ── Bước 2: COLLECT — nguồn BỔ SUNG chưa từng được trích trong bài ──────────

async function collectFreshSources(
  articleId: string,
  project: Project,
  eff: ReturnType<typeof effectiveWriterSettings>,
): Promise<Record<string, unknown>> {
  const questions =
    eff.questions.length > 0 ? eff.questions.map((q) => ({ q, type: "tb" })) : (project.researchQuestions as { q: string }[])
  const all = await collectSources({ ...project, researchQuestions: questions })
  const links = await db.articleSource.findMany({ where: { articleId }, select: { sourceId: true } })
  const existing = new Set(links.map((l) => l.sourceId))
  const fresh = all.filter((s) => !existing.has(s.sourceId)).slice(0, 6)
  return { sources: fresh as unknown as Record<string, unknown>[] }
}

// ── Bước 3: REWRITE — hoàn thiện bài, giữ trích dẫn cũ đúng số hiệu ──────────

function sourceLine(no: number, s: { title: string; venue: string | null; doi: string | null; pubDate: Date | string | null; abstract: string | null }): string {
  return (
    `[${no}] ${s.title} — ${s.venue || "?"} (${pubYear(s.pubDate)})${s.doi ? ` — DOI: ${s.doi}` : ""}\n` +
    `    ${(s.abstract || "").slice(0, 280)}`
  )
}

// ── Trích xuất bài + claims khoan dung (GLM hay quên marker / pretty-print) ────
// Thứ tự thử: marker ===CLAIMS=== → {"claims"…} ở cuối (quên marker) → code fence
// JSON cuối → toàn bộ là thân bài. Parse qua parseJsonLoose (sửa \n thô + code
// fence + auto-close JSON bị cắt cụt) — KHÔNG dùng JSON.parse strict.
type RewriteClaim = { citationNo: number; claimText: string; roleInArg?: string }

function normalizeClaimList(list: unknown): RewriteClaim[] {
  if (!Array.isArray(list)) return []
  return list
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .filter((c) => typeof c.citationNo === "number" && typeof c.claimText === "string" && (c.claimText as string).trim().length > 0)
    .map((c) => ({
      citationNo: c.citationNo as number,
      claimText: (c.claimText as string).slice(0, 500),
      roleInArg: typeof c.roleInArg === "string" ? (c.roleInArg as string).slice(0, 200) : undefined,
    }))
}

function tryParseClaimsBlock(block: string): RewriteClaim[] {
  try {
    const j = parseJsonLoose<unknown>(block)
    if (Array.isArray(j)) return normalizeClaimList(j)
    return normalizeClaimList((j as { claims?: unknown }).claims)
  } catch {
    // thử vớt mảng quanh key "claims"
    const m = block.match(/"claims"\s*:/)
    if (!m || m.index == null) return []
    const arrStart = block.indexOf("[", m.index)
    const arrEnd = block.lastIndexOf("]")
    if (arrStart < 0 || arrEnd <= arrStart) return []
    try {
      const j = parseJsonLoose<unknown>(block.slice(arrStart, arrEnd + 1))
      return normalizeClaimList(Array.isArray(j) ? j : (j as { claims?: unknown }).claims)
    } catch {
      return []
    }
  }
}

function extractArticleAndClaims(raw: string): { contentMd: string; claims: RewriteClaim[] } {
  // 1) marker chuẩn ===CLAIMS===
  const marker = raw.match(/={2,}\s*CLAIMS\s*={2,}/)
  if (marker?.index != null) {
    const contentMd = raw.slice(0, marker.index).trim()
    const claims = tryParseClaimsBlock(raw.slice(marker.index + marker[0].length))
    if (claims.length > 0) return { contentMd, claims }
    return { contentMd, claims: [] } // marker có mà JSON hỏng — caller retry
  }
  // 2) model quên marker: khối {"claims"…} ở cuối output
  const idx = raw.lastIndexOf('{"claims"')
  if (idx >= 0) {
    const claims = tryParseClaimsBlock(raw.slice(idx))
    if (claims.length > 0) return { contentMd: raw.slice(0, idx).trim(), claims }
  }
  // 3) code fence cuối cùng chứa JSON claims
  const fences = [...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)]
  for (let i = fences.length - 1; i >= 0; i--) {
    const claims = tryParseClaimsBlock(fences[i][1])
    if (claims.length > 0) return { contentMd: raw.slice(0, fences[i].index ?? 0).trim(), claims }
  }
  // 4) không vớt được — coi toàn bộ là thân bài (có thể bị cắt cụt), claims rỗng
  return { contentMd: raw.trim(), claims: [] }
}

async function rewriteArticle(
  article: Article,
  fresh: RetrievedSource[],
  audit: EnrichAuditDTO,
  eff: ReturnType<typeof effectiveWriterSettings>,
  project: Project,
): Promise<Record<string, unknown>> {
  // Bài còn đang ở Cổng 2 không? (TB có thể đã phán quyết trong lúc agent chạy)
  const cur = await db.article.findUnique({ where: { id: article.id }, select: { status: true } })
  if (!cur || cur.status !== "pending_gate2") {
    const out: EnrichEditDTO = {
      rewritten: false,
      aborted: "Bài đã rời Cổng 2 trong lúc chạy (TB đã phán quyết?) — dừng, không sửa gì.",
      wordBefore: audit.wordCount,
      wordAfter: audit.wordCount,
      frameMin: audit.frameMin,
      frameMax: audit.frameMax,
      lengthVerdict: audit.lengthVerdict,
      newCitations: 0,
      claimsMapped: 0,
      sectionsAdded: [],
      titleChanged: false,
      viLeak: false,
      sourcesFetched: fresh.length,
    }
    return out as unknown as Record<string, unknown>
  }

  // Ghép danh sách nguồn: CŨ giữ đúng số hiệu [n] · MỚI đánh số tiếp từ max+1
  const links = await db.articleSource.findMany({
    where: { articleId: article.id },
    include: { source: true },
    orderBy: { citationNo: "asc" },
  })
  const maxNo = links.reduce((m, l) => Math.max(m, l.citationNo), 0)
  const sourceMap = new Map<number, string>() // citationNo → sourceId
  const lines: string[] = []
  for (const l of links) {
    sourceMap.set(l.citationNo, l.sourceId)
    lines.push(sourceLine(l.citationNo, l.source))
  }
  let nextNo = maxNo
  const existingIds = new Set(links.map((l) => l.sourceId))
  for (const s of fresh) {
    if (existingIds.has(s.sourceId)) continue
    nextNo++
    sourceMap.set(nextNo, s.sourceId)
    existingIds.add(s.sourceId)
    lines.push(sourceLine(nextNo, s))
  }

  // Chỉ định riêng của TB (dialog Cài đặt) — cùng khối như Writer
  const tbSpec: string[] = []
  if (eff.questions.length > 0) {
    tbSpec.push(`Câu hỏi bài viết PHẢI trả lời:\n${eff.questions.map((q) => `- ${q}`).join("\n")}`)
  }
  if (eff.angles.length > 0) {
    tbSpec.push(`Ý/vấn đề cần khai thác xoay quanh chủ đề:\n${eff.angles.map((a) => `- ${a}`).join("\n")}`)
  }
  if (eff.notes.trim()) tbSpec.push(`Ghi chú của Tổng biên tập (ưu tiên cao nhất):\n${eff.notes.trim()}`)
  const tbSpecBlock = tbSpec.length > 0 ? `\n\n=== CHỈ ĐỊNH CỦA TỔNG BIÊN TẬP (bắt buộc tuân theo) ===\n${tbSpec.join("\n\n")}` : ""

  // Nhận xét kiểm định cần khắc phục
  const findings: string[] = []
  if (audit.reasons.length > 0) findings.push(`VẤN ĐỀ CẦN SỬA: ${audit.reasons.join("; ")}`)
  if (audit.depthIssues.length > 0) findings.push(`Đào sâu thêm: ${audit.depthIssues.join("; ")}`)
  if (audit.engagementIssues.length > 0) findings.push(`Tăng sức hút: ${audit.engagementIssues.join("; ")}`)
  if (audit.missingContent.length > 0) {
    findings.push(`BỔ SUNG ĐẦY ĐỦ các nội dung thiếu:${audit.missingContent.map((m) => `\n- ${m}`).join("")}`)
  }

  const rewriteMessages: { role: "user" | "assistant"; content: string }[] = [
    {
      role: "assistant",
      content:
        "Bạn là ENRICHER-WRITER của The Source (nghiên cứu ML × Xã hội). Bài dưới đây đã qua hội đồng chấm nhưng Tổng biên tập yêu cầu NGHIÊN CỨU BỔ SUNG trước khi duyệt. " +
        "NHIỆM VỤ: hoàn thiện bài HIỆN CÓ thành bản tốt hơn — KHÔNG viết từ đầu, KHÔNG đổi hướng chủ đề. QUY TẮC TUYỆT ĐỐI:\n" +
        "1. GIỮ những gì tốt: cấu trúc section hợp lý, lập luận đúng, trích dẫn [n] CŨ với ĐÚNG số hiệu ban đầu.\n" +
        "2. SỬA theo nhận xét kiểm định: đào sâu phân tích cơ chế (không liệt kê suông), tăng sức hút (hook thật, câu văn sống, không sáo rỗng/slop), bổ sung ĐẦY ĐỦ nội dung thiếu đã liệt kê.\n" +
        "3. NGUỒN: chỉ dùng nguồn trong danh sách (cũ + mới). Mọi claim mới phải gắn số [n] của nguồn tương ứng — nguồn mới ĐÃ ĐÁNH SỐ sẵn, KHÔNG tự bịa nguồn hay số hiệu.\n" +
        `4. KHUNG SỐ TỰ: ${tierGuideText(article.tier || "quick", eff.lengthOverride)} — tính bằng từ tiếng Anh của thân bài.\n` +
        "5. ẢNH: GIỮ NGUYÊN chính xác từng dòng ảnh ![alt](/images/articles/...) nếu bài có — không dịch alt, không xoá, không đổi URL, giữ đúng vị trí.\n" +
        "6. NGÔN NGỮ: 100% TIẾNG ANH — mọi heading, disclaimer, phụ lục đều tiếng Anh.\n" +
        "7. Cuối bài GIỮ ĐỦ: '## References' (cập nhật cả nguồn mới), '## AI disclosure' (tiếng Anh), '## Research Appendix' (5–10 chú giải nguồn + danh mục dataset/metric + 3–5 câu hỏi mở kiểm chứng được).\n" +
        "Xuất: toàn bài Markdown đầy đủ (markdown thuần, không HTML), rồi dòng ===CLAIMS=== rồi JSON NÉN 1 DÒNG: " +
        '{"claims":[{"citationNo":n,"claimText":"<claim trong bài>","roleInArg":"<vai trò trong lập luận>"}]} cho MỌI trích dẫn xuất hiện trong bài. ' +
        "KHÔNG được bỏ qua khối ===CLAIMS=== — dữ liệu bắt buộc; chuỗi trong JSON không chứa xuống dòng thô, không code fence quanh JSON.",
    },
    {
      role: "user",
      content:
        `Tiêu đề hiện tại: ${article.title}\n\nNHẬN XÉT KIỂM ĐỊNH CẦN KHẮC PHỤC:\n${findings.join("\n")}\n\n` +
        `DANH SÁCH NGUỒN (cũ + BỔ SUNG mới):\n${lines.join("\n")}${tbSpecBlock}\n\n` +
        `=== BÀI HIỆN TẠI ===\n${article.contentMd}`,
    },
  ]

  let raw = await llm({ projectId: project.id, messages: rewriteMessages })
  let parsed = extractArticleAndClaims(raw)
  if (parsed.claims.length === 0) {
    // GLM thỉnh thoảng quên/bỏ hỏng khối claims (đã gặp ở R2 — lỗi pretty-print) →
    // báo buộc lại đúng 1 LẦN DUY NHẤT trước khi từ bỏ (bài cũ vẫn an toàn)
    raw = await llm({
      projectId: project.id,
      messages: [
        ...rewriteMessages,
        {
          role: "assistant",
          content:
            "LƯU Ý TUYỆT ĐỐI cho lần thử này: kết thúc output BẮT BUỘC bằng dòng ===CLAIMS=== rồi duy nhất 1 dòng JSON nén: " +
            '{"claims":[{"citationNo":n,"claimText":"...","roleInArg":"..."}]} — không xuống dòng trong chuỗi, không thêm văn nào sau JSON.',
        },
      ],
    })
    parsed = extractArticleAndClaims(raw)
  }
  const contentMd = parsed.contentMd
  const claims = parsed.claims
  // Vi phạm quy tắc trích dẫn tuyệt đối → mất trắng mapping claim. Thà fail step
  // (bài cũ nguyên vẹn) còn hơn cập nhật bài không đối chiếu được.
  if (claims.length === 0) throw new Error("Bản viết lại không xuất JSON claims — bỏ, giữ nguyên bài cũ")
  const mapped = claims.filter((c) => sourceMap.has(c.citationNo))
  if (mapped.length === 0) throw new Error("Không trích dẫn nào khớp số hiệu nguồn — bỏ, giữ nguyên bài cũ")

  // Thống kê đổi thay
  const wordAfter = countWords(contentMd)
  const lengthCheck = checkLength(wordAfter, article.tier || "quick", eff.lengthOverride)
  const viLeak = hasVietnamese(contentMd)
  const titleMatch = contentMd.match(/^#\s+(.+)$/m)
  const newTitle = (titleMatch?.[1] || article.title).replace(/^["“]|["”]$/g, "").trim()
  const titleChanged = newTitle !== article.title
  const oldAngles = new Set(sectionAngles(article.contentMd))
  const sectionsAdded = sectionAngles(contentMd).filter((h) => !oldAngles.has(h))
  const maxBefore = maxNo

  // Cập nhật DB — bài GIỮ id/slug/cài đặt TB; bản dịch preview VI cũ hết hiệu lực
  const runId = await logAgentRun({
    agentRole: "enricher",
    action: "rewrite_en",
    projectId: project.id,
    resultSummary:
      `Viết lại "${newTitle}" — ${audit.wordCount.toLocaleString("vi-VN")}→${wordAfter.toLocaleString("vi-VN")} từ, ` +
      `${mapped.length} trích dẫn (${claims.filter((c) => c.citationNo > maxBefore).length} mới)`,
  })
  const embed = serializeEmbed(await embedOne(`${newTitle}\n${article.summary ?? ""}`, "passage"))
  await db.articleSource.deleteMany({ where: { articleId: article.id } })
  for (const c of mapped) {
    await db.articleSource.create({
      data: {
        id: uuidv4(),
        articleId: article.id,
        sourceId: sourceMap.get(c.citationNo)!,
        citationNo: c.citationNo,
        claimText: c.claimText.slice(0, 500),
        roleInArg: c.roleInArg?.slice(0, 200),
      },
    })
  }
  await db.article.update({
    where: { id: article.id },
    data: {
      title: newTitle,
      contentMd,
      wordCount: wordAfter,
      embed,
      writtenById: runId,
      contentVi: null,
      titleVi: null,
      contentViAt: null,
    },
  })

  const out: EnrichEditDTO = {
    rewritten: true,
    aborted: null,
    wordBefore: audit.wordCount,
    wordAfter,
    frameMin: lengthCheck.min,
    frameMax: lengthCheck.max,
    lengthVerdict: lengthCheck.verdict,
    newCitations: claims.filter((c) => c.citationNo > maxBefore).length,
    claimsMapped: mapped.length,
    sectionsAdded,
    titleChanged,
    viLeak,
    sourcesFetched: fresh.length,
  }
  return out as unknown as Record<string, unknown>
}

// ── Tóm tắt cho agent_runs ──────────────────────────────────────────────────

function enrichSummary(r: EnrichReportDTO, code: string): string {
  const bits: string[] = [`enrich ${code}: "${r.audit.wordCount.toLocaleString("vi-VN")} từ" `]
  if (r.edit?.rewritten) {
    bits.push(
      `viết lại ${r.edit.wordBefore.toLocaleString("vi-VN")}→${r.edit.wordAfter.toLocaleString("vi-VN")} từ, +${r.edit.newCitations} trích dẫn mới`,
    )
  } else if (r.aborted) {
    bits.push(`dừng: ${r.aborted.slice(0, 80)}`)
  } else {
    bits.push("không cần chỉnh sửa")
  }
  if (r.illustration) bits.push(`${r.illustration.embedded} ảnh nhúng`)
  if (r.factcheck) bits.push(`factcheck ${r.factcheck.failed} lỗi/${r.factcheck.warned} cảnh báo`)
  if (r.review) bits.push(`hội đồng lại ${r.review.avg}/10 ${r.review.pass ? "ĐẠT" : "KHÔNG đạt"}`)
  return bits.join(" · ").slice(0, 600)
}
