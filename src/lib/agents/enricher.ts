// AGENT ENRICHER (BB 29 · UI-ENRICH — nút "Nghiên cứu bổ sung" tại Cổng 2)
// 1 agent chạy TRỰC TIẾP theo lệnh TB (không chờ cron), đúng 5 năng lực TB yêu cầu:
//   1. AUDIT     — bài đúng khung số từ thiết lập chưa? · nội dung đủ chiều sâu
//                  chưa? · đủ tính hấp dẫn chưa? · cần bổ sung nội dung gì? · đã
//                  có ảnh minh hoạ chưa? (cơ khí: khung từ + ảnh + trích dẫn;
//                  LLM: chiều sâu + sức hút + nội dung thiếu)
//   2. COLLECT   — thu thập nguồn BỔ SUNG từ GraphRAG 2 tầng (nguồn mới nhập từ
//                  lần viết trước, trust ≥ 0.5, chưa từng được trích trong bài)
//   3. REWRITE   — viết lại bài HOÀN THIỆN: giữ cấu trúc + trích dẫn cũ HỢP LỆ đúng
//                  số hiệu, LOẠI trích dẫn cũ DOI chết/rút hồi (BB 33 — factcheck
//                  cơ khí TRƯỚC khi viết: nguồn chết không đưa vào danh sách,
//                  claim từng dựa vào nó phải thay bằng nguồn mới), bổ sung phân
//                  tích/nội dung thiếu bằng nguồn mới đánh số tiếp — KHÔNG viết từ
//                  đầu, KHÔNG bịa nguồn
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
import { factCheckArticle, type FactCheckResult } from "./factcheck"
import { illustrateArticle } from "./illustrator"
import { editorialReview } from "./reviewers"
import { llm, llmJson, logAgentRun, parseJsonLoose } from "./llm"
import { checkLength, hasVietnamese, tierGuideText } from "../standards"
import { effectiveWriterSettings, sectionAngles } from "../article-settings"
import { embedOne, serializeEmbed } from "../embed"
import { pubYear } from "../utils"
import { lexicalRetrieveSources } from "../lexical"
import { countWords, articleLooksTruncated, completeTruncatedArticle, WRITER_MAX_TOKENS } from "./writer"
import { stripWrapperFence } from "../article-sanitize"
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

// Danh sách lượt enrich ĐANG CHẠY (GET /api/enrich — bootstrap thanh tiến độ BB 33).
// Cùng logic với GET /api/enrich/running: lọc job running, lấy articleId từ
// idempotentKey `enrich:<uuid>:…`, khử trùng theo bài, kèm tiêu đề bài.
export async function listRunningEnrichJobs(): Promise<
  { articleId: string; title: string; jobId: string }[]
> {
  const ENRICH_JOB_RE = /^enrich:([0-9a-f-]{36}):/
  const jobs = await db.job.findMany({
    where: { jobType: "enrich", status: "running" },
    include: { steps: { where: { idempotentKey: { startsWith: "enrich:" } }, take: 1 } },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  const out: { articleId: string; title: string; jobId: string }[] = []
  const seen = new Set<string>()
  for (const j of jobs) {
    const step = j.steps[0]
    const m = step?.idempotentKey.match(ENRICH_JOB_RE)
    if (!m) continue
    const articleId = m[1]
    if (seen.has(articleId)) continue
    seen.add(articleId)
    const article = await db.article.findUnique({ where: { id: articleId }, select: { title: true } })
    if (article) out.push({ articleId, title: article.title, jobId: j.id })
  }
  return out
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

    // BB 33 — KIỂM CƠ KHÍ TRÍCH DẪN TRƯỚC cổng needsRewrite: mất ánh xạ claim↔nguồn,
    // DOI chết, claim gán nhầm nguồn (cosine yếu) là lỗi BẮT BUỘC phải viết lại kể
    // cả khi bài đẹp mọi tiêu chí khác (đó là căn nguyên 4/5 bài rớt hội đồng).
    let preFc: FactCheckResult | null = null
    let citationProblems = 0
    try {
      preFc = await factCheckArticle(articleId)
      citationProblems = preFc.noCitations ? 1 : preFc.failed + preFc.warned
    } catch {
      preFc = null // mạng lỗi — coi như không có dữ liệu, giữ hành vi cũ
    }
    if (citationProblems > 0 && !audit.needsRewrite) {
      audit.needsRewrite = true
      audit.reasons = [...audit.reasons, `trích dẫn có ${citationProblems} vấn đề cơ khí (mất ánh xạ / DOI chết / claim gán nhầm nguồn)`]
    }
    const plan = buildPlan(audit)
    if (citationProblems > 0) {
      plan.push(`Đối chiếu lại trích dẫn: ${citationProblems} vấn đề cơ khí — gán lại claim cho đúng nguồn, loại nguồn chết`)
    }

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
        rewriteArticle(article, fresh, audit, eff, project, preFc),
      )
      if (!rewritten.result) throw new Error(`rewrite skip: ${rewritten.skipReason}`)
      edit = rewritten.result as unknown as EnrichEditDTO
      if (edit.claimsSalvaged) {
        warnings.push("GLM quên khối claims JSON — đã dựng lại đối chiếu CƠ KHÍ từ marker [n] trong bài (mỗi số hiệu 1 dòng).")
      }
      if (edit.aborted) {
        aborted = edit.aborted
      } else if (edit.rewritten) {
        if (edit.viLeak) {
          warnings.push("Phát hiện ký tự tiếng Việt lẫn trong bản EN sau khi viết lại — đọc lại bài, có thể bấm Nghiên cứu bổ sung lần nữa.")
        }
        if (edit.lengthVerdict === "short") {
          warnings.push(
            `Sau viết lại số từ vẫn NGẮN hơn sàn tối thiểu ` +
              `(${edit.wordAfter.toLocaleString("vi-VN")} từ < ${edit.frameMin.toLocaleString("vi-VN")} — TB 02/12 không chấp nhận; có thể bấm Nghiên cứu bổ sung lần nữa).`,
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
    // BB 33 — truyền KẾT QUẢ CƠ KHÍ cho hội đồng: reviewer thấy đúng trạng thái sống/
    // chết DOI (doi.org) thay vì đoán từ trí nhớ — hết cảnh R1 gán "DOI không tồn
    // tại" cho nguồn 2025–2026 ngoài knowledge cutoff của model.
    let fcFull: FactCheckResult | null = null
    if (!aborted && edit?.rewritten) {
      await runner.setProgress(`enrich ${project.code}: kiểm chứng trích dẫn…`)
      const fc = await softStep(runner, "enrich:factcheck", key("factcheck"), async () => {
        const r = await factCheckArticle(articleId)
        return { failed: r.failed, warned: r.warned, clean: r.clean, checks: r.checks } as Record<string, unknown>
      })
      if (fc && typeof fc.error === "string") {
        warnings.push(`Kiểm chứng trích dẫn lỗi: ${fc.error}`)
      } else if (fc) {
        factcheck = fc as unknown as NonNullable<EnrichReportDTO["factcheck"]>
        fcFull = fc as unknown as FactCheckResult
        if (factcheck.failed > 0) {
          warnings.push(`Kiểm chứng còn ${factcheck.failed} trích dẫn LỖI — xem đối chiếu claim→DOI trên thẻ bài trước khi duyệt.`)
        }
      }

      await runner.setProgress(`enrich ${project.code}: hội đồng chấm lại…`)
      const rv = await softStep(runner, "enrich:review", key("review"), async () => {
        const r = await editorialReview(articleId, fcFull ?? undefined)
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
  const imageQuota = tier === "quick" ? 1 : 3 // BB 28: quick 1 cover · deep/series cover + 2 section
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
          "1) ĐỘ SÂU (0–10): mỗi section có phân tích CƠ CHẾ vì sao / đi sâu vào điểm nhấn, hay chỉ liệt kê sự kiện suông? Có đối chiếu nhiều góc nhìn, nêu điểm bất đồng trong văn liệu? Có triển vọng + tính ứng dụng + giới hạn? Có nêu tên dataset, cỡ mẫu/metric, loại bằng chứng? Số liệu lấy từ nghiên cứu/thử nghiệm có nêu kèm TÊN nghiên cứu, CÁCH TRIỂN KHAI và NGƯỜI/TỔ CHỨC thực hiện khi nguồn có đủ thông tin này (chỉ thị TB 03/12)?\n" +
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

  // Quyết định cần viết lại — chính sách TB 02/12: sàn MIN là cứng TUYỆT ĐỐI
  // (thiếu dù 1 từ cũng phải viết lại bổ sung — bỏ sai số 10% cũ); vượt max là
  // MỐC MỀM (được chấp nhận, không cần chỉnh) + chiều sâu/sức hút dưới 7.5
  // (bài lên Cổng 2 đã ≥8 trung bình — chỉ can thiệp khi có điểm yếu rõ) + thiếu
  // nội dung quan trọng nào đó
  const tooShort = lengthCheck.verdict === "short"
  const reasons: string[] = []
  if (tooShort) {
    reasons.push(
      `độ dài ${wordCount.toLocaleString("vi-VN")} từ dưới sàn tối thiểu ${lengthCheck.min.toLocaleString("vi-VN")} (chính sách TB 02/12 — thiếu dù 1 từ cũng phải bổ sung)`,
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
    if (audit.lengthVerdict === "short") {
      plan.push(
        `Bổ sung nội dung để đạt sàn tối thiểu ${audit.frameMin.toLocaleString("vi-VN")} từ (hiện ${audit.wordCount.toLocaleString("vi-VN")} — TB 02/12: thiếu dù 1 từ cũng không chấp nhận; vượt mốc tối đa vẫn được)`,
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
  const links = await db.articleSource.findMany({ where: { articleId }, select: { sourceId: true, source: { select: { title: true } } } })
  const existing = new Set(links.map((l) => l.sourceId))

  // BB 33 — TẦNG TỪ VỰNG: GraphRAG vector đang chạy trên embed local-hash
  // (chưa có NIM) → cosine gần như nhiễu, câu "banking labor" không lục ra
  // nguồn "labor market dynamics". Bổ sung truy vấn từ vựng (BM25-lite) dùng
  // góc khai thác EN + tiêu đề bài (đều tiếng Anh, khớp kho EN) rồi GỘP +
  // sắp lại theo điểm lexical — rewrite nhận danh mục nguồn đúng đề tài.
  const article = await db.article.findUnique({ where: { id: articleId }, select: { title: true, summary: true } })
  const lexQueries = [
    ...(article?.title ?? ""),
    ...eff.angles, // góc khai thác TB đặt — tiếng Anh
    ...(article?.summary ?? ""),
  ].filter((q) => q.trim().length > 0)
  const lex = await lexicalRetrieveSources(lexQueries, 8, { excludeIds: existing })

  const graph = await collectSources({ ...project, researchQuestions: questions })

  // gộp: nguồn lexical đứng trước (đúng đề tài), phần graph còn lại giữ sau
  const merged = new Map<string, RetrievedSource>()
  for (const h of lex) {
    merged.set(h.sourceId, {
      sourceId: h.sourceId,
      nodeId: "", // nguồn lục thẳng từ bảng Source — không qua node đồ thị
      title: h.title,
      doi: h.doi,
      venue: h.venue,
      pubDate: h.pubDate,
      abstract: h.abstract,
      trust: h.trust,
      score: h.score,
    })
  }
  for (const s of graph) {
    if (!merged.has(s.sourceId)) merged.set(s.sourceId, s)
  }
  const fresh = [...merged.values()].filter((s) => !existing.has(s.sourceId)).slice(0, 6)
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
  const out: RewriteClaim[] = []
  for (const c of list) {
    if (!c || typeof c !== "object") continue
    const o = c as Record<string, unknown>
    // BB 33 — GLM thỉnh thoảng trả citationNo dạng CHUỖI ("3") → trước đây bị
    // lọc mất trắng → nguyên lượt rewrite đổ vỡ "không xuất JSON claims".
    const no =
      typeof o.citationNo === "number"
        ? o.citationNo
        : typeof o.citationNo === "string" && /^\d+$/.test(o.citationNo.trim())
          ? Number(o.citationNo.trim())
          : null
    const text = typeof o.claimText === "string" ? o.claimText : ""
    if (no == null || text.trim().length === 0) continue
    out.push({
      citationNo: no,
      claimText: text.slice(0, 500),
      roleInArg: typeof o.roleInArg === "string" ? o.roleInArg.slice(0, 200) : undefined,
    })
  }
  return out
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
  let out: { contentMd: string; claims: RewriteClaim[] }
  // 1) marker chuẩn ===CLAIMS===
  const marker = raw.match(/={2,}\s*CLAIMS\s*={2,}/)
  if (marker?.index != null) {
    const contentMd = raw.slice(0, marker.index).trim()
    const claims = tryParseClaimsBlock(raw.slice(marker.index + marker[0].length))
    out = { contentMd, claims } // claims rỗng nếu JSON hỏng — caller retry
  } else {
    // 2) model quên marker: khối {"claims"…} ở cuối output
    const idx = raw.lastIndexOf('{"claims"')
    let fromIdx: { contentMd: string; claims: RewriteClaim[] } | null = null
    if (idx >= 0) {
      const claims = tryParseClaimsBlock(raw.slice(idx))
      if (claims.length > 0) fromIdx = { contentMd: raw.slice(0, idx).trim(), claims }
    }
    if (fromIdx) {
      out = fromIdx
    } else {
      // 3) code fence cuối cùng chứa JSON claims
      const fences = [...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)]
      let found: { contentMd: string; claims: RewriteClaim[] } | null = null
      for (let i = fences.length - 1; i >= 0; i--) {
        const claims = tryParseClaimsBlock(fences[i][1])
        if (claims.length > 0) {
          found = { contentMd: raw.slice(0, fences[i].index ?? 0).trim(), claims }
          break
        }
      }
      // 4) không vớt được — coi toàn bộ là thân bài (có thể bị cắt cụt), claims rỗng
      out = found ?? { contentMd: raw.trim(), claims: [] }
    }
  }
  // FIX 23/11/2026 (bài RAGS-01 hiện Markdown thô ở Cổng 2): GLM đôi khi bọc cả
  // bài trong fence "```markdown … ```" — lột wrapper ở MỌI đường xuất, đồng bộ
  // với lớp vá của Writer (draftArticle).
  return { contentMd: stripWrapperFence(out.contentMd).contentMd, claims: out.claims }
}

async function rewriteArticle(
  article: Article,
  fresh: RetrievedSource[],
  audit: EnrichAuditDTO,
  eff: ReturnType<typeof effectiveWriterSettings>,
  project: Project,
  preFc?: FactCheckResult | null,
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
      droppedCitations: 0,
      sectionsAdded: [],
      titleChanged: false,
      viLeak: false,
      sourcesFetched: fresh.length,
    }
    return out as unknown as Record<string, unknown>
  }

  // Ghép danh sách nguồn: CŨ hợp lệ giữ đúng số hiệu [n] · MỚI đánh số tiếp từ max+1
  // BB 33 — FACTCHECK CƠ KHÍ TRƯỚC KHI VIẾT: trích dẫn cũ DOI chết / nguồn rút hồi
  // bị LOẠI khỏi danh sách (điểm liệt theo chuẩn hội đồng). LLM được chỉ rõ phải
  // thay claim từng dựa vào nguồn chết bằng nguồn mới tương đồng — hết cảnh lượt
  // enrich nào cũng "giữ nguyên trích dẫn cũ" nên DOI bịa sống mãi mãi.
  const links = await db.articleSource.findMany({
    where: { articleId: article.id },
    include: { source: true },
    orderBy: { citationNo: "asc" },
  })
  let droppedCitations = 0
  const badFindings: string[] = []
  let deadNos = new Set<number>()
  let pre: FactCheckResult | null = preFc ?? null
  try {
    if (!pre) pre = await factCheckArticle(article.id)
    const dead = pre.checks.filter((c) => c.status === "fail")
    const weak = pre.checks.filter((c) => c.status === "warn")
    deadNos = new Set(dead.map((c) => c.citationNo))
    if (pre.noCitations) {
      // BB 33 — bài MẤT ánh xạ trích dẫn (0 claim↔nguồn: lượt enrich cũ dở dang
      // dừng giữa deleteMany→create) → đánh số lại toàn bộ từ danh mục nguồn mới
      badFindings.push(
        "ÁNH XẠ TRÍCH DẪN BỊ MẤT HOÀN TOÀN (cơ sở dữ liệu: 0 claim khớp nguồn — lượt chạy cũ dở dang). " +
          "Đánh số lại TOÀN BỘ trích dẫn của bài theo danh mục nguồn dưới đây (bắt đầu [1]); mọi claim trong bài PHẢI khớp một nguồn thật trong danh mục — KHÔNG giữ số hiệu cũ, KHÔNG bịa số hiệu không có trong danh mục.",
      )
    }
    if (dead.length > 0) {
      badFindings.push(
        `CÁC NGUỒN CŨ BỊ LOẠI (kiểm cơ khí doi.org: DOI chết / nguồn rút hồi — điểm liệt, KHÔNG được trích tiếp):\n${dead
          .map((c) => `- [${c.citationNo}] ${c.sourceTitle.slice(0, 90)}${c.note ? ` — ${c.note}` : ""}`)
          .join("\n")}\n→ Mọi claim từng dựa vào các số hiệu này PHẢI thay bằng nguồn mới tương đồng trong danh mục (đã đánh số sẵn) hoặc BỎ HẲN claim nếu không có nguồn thật. KHÔNG dùng lại số hiệu đã loại; References không chứa nguồn đã loại.`,
      )
      droppedCitations = dead.length
    }
    if (weak.length > 0) {
      badFindings.push(
        `TRÍCH DẪN CẦN ĐỐI CHIẾU LẠI (cơ khí cảnh báo — DOI không kiểm được hoặc claim↔nguồn khớp yếu):\n${weak
          .map((c) => `- [${c.citationNo}] ${c.sourceTitle.slice(0, 90)}${c.note ? ` — ${c.note}` : ""}`)
          .join("\n")}\n→ Khi viết lại, siết lại claim cho khớp đúng nội dung nguồn hoặc đổi sang nguồn khác phù hợp hơn.`,
      )
    }
  } catch {
    // kiểm cơ khí lỗi mạng → giữ nguyên hành vi cũ (không loại gì) — an toàn
  }
  // (đã lấy preFc từ runEnrich — không chạy lại factcheck ở đây)
  const keptLinks = links.filter((l) => !deadNos.has(l.citationNo))
  const maxNo = links.reduce((m, l) => Math.max(m, l.citationNo), 0)
  const sourceMap = new Map<number, string>() // citationNo → sourceId
  const lines: string[] = []
  for (const l of keptLinks) {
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

  // Nhận xét kiểm định cần khắc phục (BB 33: nguồn chết đứng ĐẦU — quan trọng nhất)
  const findings: string[] = [...badFindings]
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
        "1. GIỮ những gì tốt: cấu trúc section hợp lý, lập luận đúng, trích dẫn [n] CŨ với ĐÚNG số hiệu ban đầu. DANH MỤCH NGUỒN chỉ chứa nguồn ĐƯỢC PHÉP dùng — nếu nhận xét kiểm định LIỆT KÊ nguồn bị LOẠI thì KHÔNG BAO GIỜ trích lại số hiệu đó, và References không chứa nguồn đã loại.\n" +
        "2. SỬA theo nhận xét kiểm định: đào sâu phân tích cơ chế (không liệt kê suông), tăng sức hút (hook thật, câu văn sống, không sáo rỗng/slop), bổ sung ĐẦY ĐỦ nội dung thiếu đã liệt kê.\n" +
        "3. NGUỒN: chỉ dùng nguồn trong danh sách (cũ + mới). Mọi claim mới phải gắn số [n] của nguồn tương ứng — nguồn mới ĐÃ ĐÁNH SỐ sẵn, KHÔNG tự bịa nguồn hay số hiệu.\n" +
        // TB 03/12 — nguồn gốc số liệu: bản bổ sung nghiên cứu cũng phải nêu
        // tên nghiên cứu + cách triển khai + người thực hiện (khi nguồn có thông tin)
        "4. NGUỒN GỐC SỐ LIỆU (chỉ thị TB 03/12): mọi số liệu/kết quả từ một nghiên cứu, thử nghiệm hay thí nghiệm phải nêu kèm TÊN nghiên cứu đó, CÁCH TRIỂN KHAI (thiết kế thí nghiệm, bối cảnh, quy mô) và NGƯỜI/TỔ CHỨC thực hiện — với điều kiện nguồn cung cấp các thông tin này; thông tin nào nguồn không có thì lược bỏ, tuyệt đối KHÔNG bịa ra.\n" +
        `5. KHUNG SỐ TỰ: ${tierGuideText(article.tier || "quick", eff.lengthOverride)} — tính bằng từ tiếng Anh của thân bài. ĐỘ HOÀN CHỈNH ƯU TIÊN TRÊN KHUNG (chỉ thị TB 25/11): nếu nội dung đầy đủ cần vượt khung max thì ĐƯỢC PHÉP VƯỢT — KHÔNG cắt bớt phần cuối cho vừa khung, KHÔNG kết thúc giữa câu, KHÔNG ngắn hơn mức tối thiểu; bài chỉ xong khi đủ phần kết + '## References' + '## Research Appendix'.\n` +
        "6. ẢNH: GIỮ NGUYÊN chính xác từng dòng ảnh ![alt](/images/articles/...) nếu bài có — không dịch alt, không xoá, không đổi URL, giữ đúng vị trí.\n" +
        "7. NGÔN NGỮ: 100% TIẾNG ANH — mọi heading, disclaimer, phụ lục đều tiếng Anh.\n" +
        "8. Cuối bài GIỮ ĐỦ: '## References' (cập nhật cả nguồn mới) và '## Research Appendix' (5–10 chú giải nguồn + danh mục dataset/metric). KHÔNG viết mục 'AI disclosure' (đã bỏ theo chỉ thị TB 17/11/2026) — nếu bài cũ có thì XOÁ khỏi bản viết lại. KHÔNG đưa câu hỏi mở vào bài — module Ý tưởng tự tổng hợp. Nếu bài cũ có mục câu hỏi mở thì XOÁ khỏi bản viết lại.\n" +
        "Xuất: toàn bài Markdown đầy đủ (markdown thuần, không HTML), BẮT ĐẦU trực tiếp bằng dòng '# Tiêu đề' — KHÔNG bọc cả bài trong code fence (không có ```markdown hay ``` bao quanh); rồi dòng ===CLAIMS=== rồi JSON NÉN 1 DÒNG: " +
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

  let raw = await llm({ projectId: project.id, maxTokens: WRITER_MAX_TOKENS, messages: rewriteMessages })
  let parsed = extractArticleAndClaims(raw)
  let claimsSalvaged = false
  if (parsed.claims.length === 0) {
    // GLM thỉnh thoảng quên/bỏ hỏng khối claims (đã gặp ở R2 — lỗi pretty-print) →
    // báo buộc lại đúng 1 LẦN DUY NHẤT trước khi từ bỏ (bài cũ vẫn an toàn)
    raw = await llm({
      projectId: project.id,
      maxTokens: WRITER_MAX_TOKENS,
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

  // BB 34.2 (25/11 — bài Rescorla-Wagner cụt giữa câu ở Cổng 2): viết lại cả bài
  // 1 call cũng đụng trần output token — bài đứt giữa câu, mất phần kết +
  // References/Research Appendix (chính là vụ này). Tiếp nối từ đúng chỗ đứt
  // TRƯỚC khi cứu vọt claims: khối JSON ở cuối output bị cắt cụt cùng bài →
  // salvage marker phía dưới quét TOÀN BÀI ĐÃ HOÀN CHỈNH cho ánh xạ đầy đủ.
  if (articleLooksTruncated(parsed.contentMd)) {
    const done = await completeTruncatedArticle({
      projectId: project.id,
      contentMd: parsed.contentMd,
      writerSystem: rewriteMessages[0].content,
      buildBrief: (md) =>
        `Hoàn tất phần còn thiếu của bài theo cùng chỉ dẫn lượt viết lại gốc ở trên (giữ nguồn đúng số hiệu, đào sâu theo nhận xét kiểm định).` +
        (!/^##\s+References\b/m.test(md) ? " Bài hiện CHƯA có '## References' — phải có (liệt kê nguồn trong DANH SÁCH NGUỒN theo đúng số hiệu)." : "") +
        (!/^##\s+Research\s+Appendix\b/m.test(md) ? " Bài hiện CHƯA có '## Research Appendix' — phải có (5–10 chú giải nguồn + danh mục dataset/metric)." : "") +
        `\n\n=== DANH SÁCH NGUỒN (chỉ trích các số hiệu này) ===\n${lines.join("\n")}`,
      validCitationNos: [...sourceMap.keys()],
    })
    const mdFull = done.contentMd
    // JSON claims lượt gốc có thể parse được một phần (auto-close) — gộp nốt số
    // hiệu CHƯA có mặt từ marker trong bài hoàn chỉnh (đủ ánh xạ ArticleSource).
    const have = new Set(parsed.claims.map((c) => c.citationNo))
    for (const m of mdFull.matchAll(/\[([0-9]{1,3})\]/g)) {
      const n = Number(m[1])
      if (sourceMap.has(n) && !have.has(n)) {
        const before = mdFull.slice(Math.max(0, (m.index ?? 0) - 400), m.index ?? 0)
        const sentence = (before.split(/(?<=[.!?])\s+/).pop() ?? "").trim()
        parsed.claims.push({ citationNo: n, claimText: `${sentence} [${n}]`.trim().slice(0, 500) })
        have.add(n)
        claimsSalvaged = true
      }
    }
    parsed = { ...parsed, contentMd: mdFull }
  }
  // BB 33 — CỨU VỢT (bỏ hẳn lỗi "không xuất JSON claims" hay tái phát): bài viết
  // thường ĐẦY ĐỦ, chỉ khối claims JSON bị quên/hỏng — trước đây bỏ cả lượt khiến
  // TB phải bấm đi bấm lại nhiều lần (Creative từng fail 3 lượt liền ngày 14/11).
  // Giờ: dựng lại đối chiếu CƠ KHÍ từ marker [n] trong chính thân bài — mỗi số
  // hiệu 1 dòng, claimText = câu chứa marker; số hiệu không có trong danh mục
  // nguồn (đã loại/sai) bị lọc bỏ y như ClaimsList hoạt động.
  if (parsed.claims.length === 0 && parsed.contentMd.length > 500) {
    const salvage: RewriteClaim[] = []
    const seenNos = new Set<number>()
    for (const m of parsed.contentMd.matchAll(/\[([0-9]{1,3})\]/g)) {
      const n = Number(m[1])
      if (!sourceMap.has(n) || seenNos.has(n)) continue
      seenNos.add(n)
      const before = parsed.contentMd.slice(Math.max(0, (m.index ?? 0) - 400), m.index ?? 0)
      const sentence = (before.split(/(?<=[.!?])\s+/).pop() ?? "").trim()
      salvage.push({
        citationNo: n,
        claimText: `${sentence} [${n}]`.trim().slice(0, 500),
      })
    }
    if (salvage.length > 0) {
      parsed = { contentMd: parsed.contentMd, claims: salvage }
      claimsSalvaged = true
    }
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
    droppedCitations,
    claimsSalvaged,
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
      `viết lại ${r.edit.wordBefore.toLocaleString("vi-VN")}→${r.edit.wordAfter.toLocaleString("vi-VN")} từ, +${r.edit.newCitations} trích dẫn mới` +
        (r.edit.droppedCitations ? `, loại ${r.edit.droppedCitations} trích dẫn chết` : ""),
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
