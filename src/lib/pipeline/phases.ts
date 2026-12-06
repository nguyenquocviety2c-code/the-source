// ORCHESTRATOR 6 PHA CRON (BB mục 11) — mỗi pha idempotent, chạy nhiều lượt wake-up tiếp nối
import { db } from "../db"
import { makeRunner, reviveStaleSteps, type StepRunner } from "./machine"
import { runIngestion, recheckStaleSources } from "./ingest"
import { proposeCharters, insertCharters } from "../agents/scout"
import { collectSources, makeOutline, type RetrievedSource } from "../agents/researcher"
import { draftArticle, translateArticle } from "../agents/writer"
import { extractIdeasFromArticle } from "../agents/ideas"
import { factCheckArticle } from "../agents/factcheck"
import { illustrateArticle, reembedImagesForVi } from "../agents/illustrator"
import { editorialReview } from "../agents/reviewers"
import { publishToMedium, publishToBlogger } from "../publish/adapters"
import { config } from "../config"
import { llmJson, logAgentRun } from "../agents/llm"
import { embedOne, serializeEmbed, parseEmbed, cosine } from "../embed"
import { uuidv4 } from "../ids"
import { loadRubric, isPass } from "../rubric"
import { checkLength, hasVietnamese, tierOf, type LengthOverride } from "../standards"
import { effectiveWriterSettings } from "../article-settings"
import { startViTranslationJob, getViJob } from "../translate-job"
import { detectCommunities } from "../leiden"
import { syncVectorColumn } from "../graph"
import { computeDomainDigests } from "../digest"
import { runGoldenEval, isoYearWeek } from "../eval/golden"

export type PhaseName = "ingest" | "scout" | "research" | "review" | "publish" | "consolidate"

export type PhaseSummary = Record<string, unknown>

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80)
}

// FIX 05/12 — chống sinh HÀNG CHỜ CỔNG 2 TRÙNG BÀI (root cause console error
// "duplicate key" tại QueueScreen). Bài revision được viết lại/cắm lại chấm
// trong khi hàng pending cũ chưa được TB phán quyết → tạo thêm hàng mới làm
// Cổng 2 render 2 thẻ cùng bài (key=articleId) + badge overview đếm sai.
// Nguyên tắc: 1 bài chỉ có TỐI ĐA 1 hàng pending tại mọi thời điểm — đóng gói
// lại khi hàng cũ còn sống thì CẬP NHẬT đúng hàng đó (note mới nhất), không tạo.
async function upsertGate2Pending(articleId: string, note: string): Promise<void> {
  const existing = await db.gateDecision.findFirst({
    where: { gate: 2, entityId: articleId, decision: "pending" },
    orderBy: { createdAt: "desc" },
  })
  if (existing) {
    await db.gateDecision.update({ where: { id: existing.id }, data: { note } })
  } else {
    await db.gateDecision.create({
      data: { id: uuidv4(), gate: 2, entityId: articleId, decision: "pending", note },
    })
  }
}

// ─────────────────────────── INGEST (05:30) ───────────────────────────
async function phaseIngest(runner: StepRunner): Promise<PhaseSummary> {
  const revived = await reviveStaleSteps()
  const summary = await runIngestion(runner)
  // FIX 23/11/2026: node mới ingest chỉ có embed JSON — cột vec (pgvector) trước đây
  // chờ CONSOLIDATE đêm sau mới đồng bộ; khi cron bị gỡ (chạy tay) node mới TÀNG HÌNH
  // với dense search suốt nhiều ngày (CSS/HEALTH 23/11 retrieval không thấy nguồn vừa
  // nạp). Đồng bộ ngay khi ingest xong — 1 câu UPDATE, best-effort không chặn pha.
  try {
    const synced = await syncVectorColumn()
    if (synced.synced && synced.rows > 0) console.log(`[ingest] vec đồng bộ thêm ${synced.rows} node mới`)
  } catch {
    /* pgvector chưa dựng (SQLite dev) — bỏ qua */
  }
  return { revivedSteps: revived, ...summary }
}

// ─────────────────────────── SCOUT (06:00) ───────────────────────────
async function phaseScout(runner: StepRunner): Promise<PhaseSummary> {
  const dateKey = new Date().toISOString().slice(0, 10)
  const out = await runner.runStep("scout:propose_charters", `scout:${dateKey}`, async () => {
    const { proposals, runId } = await proposeCharters({ count: 2 })
    const ids = await insertCharters(proposals, runId)
    return { proposed: proposals.map((p) => ({ code: p.code, title: p.title, domain: p.domain })), inserted: ids.length }
  })
  return (out.result as PhaseSummary) ?? { proposed: [], inserted: 0 }
}

// ─────────────────────────── RESEARCH (06:30–08:30, nhiều lượt tiếp nối) ───────────────────────────
// ── CHUỖI SAU-DRAFT CHUNG (BB 27 tách ra cho cả 2 luồng: bài mới + viết lại revision) ──
// 3b) khung độ dài + thuần EN → 4) fact_check → 5) review → 6) gate2_package.
// Trả về note để caller push vào summary; throw khi lỗi hệ thống.
// Export (25/11): script cứu bài (run-chain-*.mts) tái dùng đúng chuỗi này với
// cùng prefix step-key của lượt draft gốc.
export async function finishArticleChain(
  runner: StepRunner,
  project: { id: string; code: string; productType: string },
  opts: { articleId: string; prefix: string; wordCount: number; lengthOverride?: LengthOverride | null; viLeak?: boolean },
): Promise<Record<string, unknown>> {
  const { articleId, prefix } = opts
  // 3b) cưỡng chế khung độ dài (BB 26.1 / khung TB tự chỉnh — BB 27) + bài EN phải thuần EN (TB 13/11).
  // CHÍNH SÁCH ĐỘ DÀI TB 25/11 (BB 34.2) — siết chặt 02/12 theo chỉ thị TB:
  //  - MIN là SÀN CỨNG TUYỆT ĐỐI: thiếu DÙ 1 TỪ cũng không chấp nhận → revision viết lại
  //    (bỏ sai số 10% cũ — bài 1.536/1.600 từ không được chui lọt nữa).
  //  - MAX chỉ là MỐC MỀM: bài vượt max để đủ nội dung là CHẤP NHẬN — không gác cơ khí.
  const draftLength = checkLength(opts.wordCount, project.productType, opts.lengthOverride ?? null)
  const tooShort = draftLength.verdict === "short"
  // MAX là MỐC MỀM TUYỆT ĐỐI (chỉ thị TB 25/11 — vụ RAGS-11 draft 7.769 từ trọn vẹn
  // bị guard 2× gác oan): vượt max KHÔNG còn gác cơ khí — reviewer chấm c7/c8, TB
  // phán quyết cuối tại Cổng 2. Chỉ sàn MIN mới là cứng.
  if (tooShort || opts.viLeak) {
    const reasons = [
      tooShort
        ? `độ dài thiếu sàn cứng khung ${draftLength.tier} (${draftLength.wordCount} từ < ${draftLength.min} — chính sách TB 02/12: thiếu dù 1 từ cũng không chấp nhận)`
        : null,
      opts.viLeak ? "phát hiện ký tự tiếng Việt lẫn trong bản EN (bài đăng phải thuần EN)" : null,
    ]
      .filter(Boolean)
      .join("; ")
    await db.article.update({ where: { id: articleId }, data: { status: "revision" } })
    return { articleId, note: `${reasons} — chuyển revision viết lại` }
  }

  // 4) fact_check (cơ khí — DOI sống, rút hồi, đối chiếu cosine)
  const checked = await runner.runStep("research:fact_check", `${prefix}:factcheck`, async () => {
    const fc = await factCheckArticle(articleId)
    await db.article.update({ where: { id: articleId }, data: { status: fc.failed === 0 ? "citation_checked" : "revision" } })
    return fc as unknown as Record<string, unknown>
  })
  if (!checked.result) throw new Error(`factcheck skip: ${checked.skipReason}`)
  const fc = checked.result as unknown as { failed: number; warned: number; clean: boolean; noCitations?: boolean }
  if (fc.failed > 0) {
    // FIX rà soát 11/2026: tách lời-gian rõ cho lỗi 0 trích dẫn — chuẩn "mọi claim có [n]"
    const reason = fc.noCitations
      ? "fact_check: bài KHÔNG có trích dẫn [n] nào — vi phạm quy tắc trích dẫn tuyệt đối, chuyển revision viết lại"
      : `fact_check: ${fc.failed} fail — bài chuyển revision, chờ Researcher sửa`
    return { articleId, note: reason }
  }

  // FIX 06/12 (TB chỉ thị “siết kiểm định cơ khí” — nhiều bài lên Cổng 2 với cảnh
  // báo đối chiếu yếu): nhiều cảnh báo HOẶC cosine trung bình quá thấp → KHÔNG cho
  // lên cổng — chuyển revision kèm danh sách cảnh báo (ghi vào settings) để lượt
  // viết lại gán lại claim cho đúng nguồn. Ngưỡng TB duyệt: ≥ 2 cảnh báo hoặc
  // avgSupport < 0.3 (avgSupport tính trên các claim có cosine, cùng công thức
  // persistFactcheckSummary hiển thị tại Cổng 2).
  const fcFull = checked.result as unknown as import("../agents/factcheck").FactCheckResult
  const withSupport = fcFull.checks.filter((c) => c.support > 0)
  const avgSupport = withSupport.length > 0 ? withSupport.reduce((s, c) => s + c.support, 0) / withSupport.length : null
  const fcWarns = fcFull.checks.filter((c) => c.status === "warn")
  if (fcWarns.length >= 2 || (avgSupport !== null && avgSupport < 0.3)) {
    const warnList = fcWarns
      .map((c) => `[${c.citationNo}] ${c.note ?? "đối chiếu yếu"} (cosine ${c.support}) — "${(c.sourceTitle ?? "").slice(0, 80)}"`)
      .join("\n")
    try {
      const art = await db.article.findUnique({ where: { id: articleId }, select: { settings: true } })
      const prev = (art?.settings as Record<string, unknown> | null) ?? null
      await db.article.update({
        where: { id: articleId },
        data: {
          status: "revision",
          settings: {
            ...prev,
            factcheckWarnings: {
              at: new Date().toISOString(),
              avgSupport: avgSupport !== null ? Math.round(avgSupport * 100) / 100 : null,
              warnings: fcWarns.map((c) => ({ citationNo: c.citationNo, note: c.note, support: c.support, sourceTitle: c.sourceTitle })),
            },
          },
        },
      })
    } catch {
      /* ghi cài đặt thất bại không được chặn việc chuyển revision */
    }
    return {
      articleId,
      note: `kiểm định cơ khí chưa đạt — ${fcWarns.length} cảnh báo đối chiếu yếu${avgSupport !== null ? ` · cosine trung bình ${Math.round(avgSupport * 100) / 100}` : ""} — chuyển revision, lượt viết lại gán lại claim cho đúng nguồn:\n${warnList}`,
    }
  }

  // 5) editorial_review — 3 reviewer chấm mù (BB 33: kèm factcheck cơ khí vừa chạy
  //     ở bước 4 — reviewer thấy đúng trạng thái sống/chết DOI, khỏi đoán từ trí nhớ)
  const fcForReview = checked.result as unknown as import("../agents/factcheck").FactCheckResult
  const reviewed = await runner.runStep("research:editorial_review", `${prefix}:review`, async () => {
    const r = await editorialReview(articleId, fcForReview)
    return { avg: r.avg, pass: r.pass, reviews: r.reviews as unknown as Record<string, unknown>[] }
  })
  if (!reviewed.result) throw new Error(`review skip: ${reviewed.skipReason}`)
  const rev = reviewed.result as unknown as { avg: number; pass: boolean }
  // FIX 24/11 (replay idempotent): khi step review bị SKIP (chạy lại cùng ngày — kết quả
  // cũ theo dateKey), KHÔNG lật board_review nữa — trạng thái cuối của lượt chạy cũ đã
  // do gate2_package đặt (revision nếu pass=false, pending_gate2 nếu pass). Lật vô điều
  // kiện sẽ đưa bài pass=false kẹt nhầm ở board_review — phase research hôm sau skip
  // đề tài (inFlight), chỉ review phase chấm lại nội dung cũ thay vì viết lại.
  if (!reviewed.skipped) {
    await db.article.update({ where: { id: articleId }, data: { status: "board_review" } })
  }

  // 6) gate2_package — ≥ 8/10 mới lên Cổng 2 (BB 26.1 siết từ 7)
  // UI-ILL · BB 28: minh hoạ bài trước khi lên Cổng 2 — TB duyệt TRỌN GÓI
  // (văn + ảnh) trong dialog Đọc toàn bài. Best-effort: ảnh hỏng/QA fail
  // không bao giờ chặn bài lên cổng.
  const packaged = await runner.runStep("research:gate2_package", `${prefix}:package`, async () => {
    if (!rev.pass) {
      await db.article.update({ where: { id: articleId }, data: { status: "revision" } })
      // FIX 23/11: chuỗi cũ ghi "avg X < 8" kể cả khi avg ≥ 8 nhưng 1 reviewer dưới
      // ngưỡng (vụ CSS lượt 9: avg 8.43 bị ghi oan "8.43 < 8") — nêu đúng lý do.
      const weak = (reviewed.result as unknown as { reviews: { reviewer: string; total: number; verdict: boolean }[] })
        .reviews.filter((r) => !r.verdict)
        .map((r) => `${r.reviewer}=${r.total}`)
        .join(", ")
      return {
        packaged: false,
        reason:
          weak.length > 0
            ? `avg ${rev.avg} đạt nhưng reviewer chưa đồng thuận (${weak} < 8) — bị gác, viết lại`
            : `avg ${rev.avg} < 8 — bị gác, không lên Cổng 2`,
      }
    }
    let illus: Record<string, unknown> | undefined
    try {
      illus = (await illustrateArticle(articleId)) as unknown as Record<string, unknown>
    } catch (e) {
      illus = { note: `illustrator bỏ qua: ${(e as Error).message.slice(0, 100)}` }
    }
    await db.article.update({ where: { id: articleId }, data: { status: "pending_gate2" } })
    // FIX 05/12 — upsert (hàng pending cũ còn sống → ghi đè note, không tạo trùng)
    await upsertGate2Pending(
      articleId,
      `Đóng gói bởi pipeline — avg ${rev.avg}/10${(illus as { embedded?: number })?.embedded ? ` · ${illus.embedded} ảnh minh hoạ` : ""}`,
    )
    // AUTO-VI (chỉ thị TB 28/11): bài EN hoàn thành với điểm ≥ 8 (đóng gói lên Cổng 2)
    // → TỰ ĐỘNG mở job dịch VI ngay, không đợi TB bấm Song ngữ. Job chạy nền
    // theo đúng mô hình job của route translate (idempotent — có sẵn/đang chạy thì bỏ).
    // 29/11 — VI-REVIEWER đã bỏ (chỉ thị TB): job chỉ dịch; TB trực tiếp biên tập.
    // Best-effort: lỗi mở job không bao giờ chặn bài lên cổng (TB bấm Song ngữ là chạy tay).
    let autoVi: string = "?"
    try {
      autoVi = await startViTranslationJob(articleId)
    } catch (e) {
      autoVi = `lỗi: ${(e as Error).message.slice(0, 120)}`
    }
    return { packaged: true, avg: rev.avg, autoVi, illustration: illus }
  })
  const packagedResult = (packaged.result as Record<string, unknown>) ?? { articleId }
  if (draftLength.verdict === "long") {
    packagedResult.lengthNote = `bài ${draftLength.wordCount} từ vượt mốc max ${draftLength.max} (khung ${draftLength.tier}) — mốc mềm TB 25/11: cho qua, reviewer chấm c7/c8`
  }
  return packagedResult
}

async function phaseResearch(runner: StepRunner, onlyProjectId?: string): Promise<PhaseSummary> {
  // projectId (từ POST /api/pipeline) → chỉ xử lý 1 đề tài — chạy tay sau khi TB duyệt
  // charter ở Cổng 1 mà không quét cả hàng đợi (đề tài khác có thể sắp hết budget).
  const projects = await db.project.findMany({
    where: onlyProjectId ? { id: onlyProjectId, status: "active" } : { status: "active" },
  })
  const results: Record<string, unknown>[] = []
  for (const project of projects) {
    const articles = await db.article.findMany({
      where: { projectId: project.id, parentArticleId: null },
      orderBy: { createdAt: "asc" },
    })
    const inFlight = articles.filter((a) => ["draft", "citation_checked", "board_review", "pending_gate2"].includes(a.status))
    if (inFlight.length > 0) {
      results.push({ project: project.code, note: `bỏ qua — có ${inFlight.length} bài chưa đóng gói (chờ TB/chờ hoàn tất)` })
      continue
    }
    if (project.llmBudget > 0 && project.llmUsed >= project.llmBudget) {
      results.push({ project: project.code, note: `bỏ qua — hết trần LLM ${project.llmUsed}/${project.llmBudget}` })
      continue
    }
    // ── BB 27 · BÀI REVISION: VIẾT LẠI CHÍNH BÀI ĐÓ theo cài đặt TB (dialog Cài đặt
    // tại Cổng 2: khung số từ, câu hỏi, góc khai thác, ghi chú) — không tạo bài mới.
    const revisionArt = [...articles].reverse().find((a) => a.status === "revision")
    if (revisionArt) {
      const eff = effectiveWriterSettings(revisionArt.settings)
      // TB 28/11 — “điểm không trên 8 → xác định thiếu sót + đánh giá lại”: nạp
      // nhận xét điểm trừ của 3 reviewer lượt chấm gần nhất (vẫn còn trong DB
      // trước khi editorial_review xoá khi chấm lại) vào ghi chú Writer — viết
      // lại nhắm thẳng vào chỗ bị trừ thay vì viết lại “mù”.
      const prevReviews = await db.review.findMany({
        where: { articleId: revisionArt.id },
        orderBy: { reviewer: "asc" },
      })
      const deficiencyNotes = prevReviews
        .map((r) => `- ${r.reviewer} (${r.total}/10${r.verdict ? "" : " · FAIL"}): ${r.notes}`)
        .join("\n")
      // FIX 06/12 — nạp danh sách cảnh báo KIỂM ĐỊNH CƠ KHÍ (finishArticleChain ghi
      // settings.factcheckWarnings khi bài bị gác vì ≥ 2 cảnh báo đối chiếu yếu)
      // vào ghi chú viết lại — Writer gán lại claim cho đúng nguồn / bỏ claim lệch.
      const fcWarnBlock = (revisionArt.settings as Record<string, unknown> | null)?.factcheckWarnings as
        | { at: string; avgSupport: number | null; warnings: { citationNo: number; note?: string; support: number; sourceTitle?: string }[] }
        | undefined
      const fcWarnNotes =
        fcWarnBlock && fcWarnBlock.warnings && fcWarnBlock.warnings.length > 0
          ? `[THIẾU SÓT KIỂM ĐỊNH CƠ KHÍ (đối chiếu cosine yếu — claims gán nhầm nguồn/nguồn lệch lĩnh vực. Gán lại claim cho đúng nguồn có nội dung khớp, hoặc bỏ claim; nguồn không khớp nội dung thì KHÔNG trích lại)]:\n${fcWarnBlock.warnings
              .map((w) => `[${w.citationNo}] ${w.note ?? ""} (cosine ${w.support}) — "${(w.sourceTitle ?? "").slice(0, 80)}"`)
              .join("\n")}`
          : null
      const rewriteNotes = [
        eff.notes || null,
        deficiencyNotes
          ? `[THIẾU SÓT REVIEWER LƯỢT CHẤM TRƯỚC — bài bị gác vì chưa đạt ≥ 8/10. Ưu tiên sửa các điểm sau, KHÔNG lặp lại]:\n${deficiencyNotes}`
          : null,
        fcWarnNotes,
      ]
        .filter(Boolean)
        .join("\n\n")
      // TB 02/12 chiều — "Bổ sung bài ColPali chuyển thẳng qua Cổng 2": bỏ khóa cứng
      // 1 lượt viết lại/ngày UTC (trước đây lượt 2 của ColPali bị khóa cả ngày, cron
      // phải chờ 07:00 sáng hôm sau). Thay bằng ĐÁNH SỐ LƯỢT (a1, a2, …):
      //  - mỗi lượt viết lại HOÀN TẤT (step rewrite_en done) mở lượt kế tiếp ngay trong ngày;
      //  - lượt đang dở (step failed giữa chừng) giữ nguyên key → tiếp nối (↷) đúng cơ chế;
      //  - trần 4 lượt/ngày UTC (env REVISION_REWRITES_PER_DAY) giữ kỷ luật ngân sách LLM —
      //    hết trần mới chờ sang ngày sau.
      const dateKey = new Date().toISOString().slice(0, 10)
      const revRoot = `research:${project.code}:rev:${revisionArt.id.slice(0, 8)}`
      const rewritesToday = await db.jobStep.count({
        where: {
          idempotentKey: { startsWith: `${revRoot}:` },
          name: "research:rewrite_en",
          status: "done",
          startedAt: { gte: new Date(`${dateKey}T00:00:00.000Z`) },
        },
      })
      // TB 02/12 chiều (chỉ thị trực tiếp): ColPali phải lên Cổng 2 TRONG NGÀY —
      // trần nâng 3 → 4 lượt/ngày UTC cho trường hợp cạnh tranh; hết trần mới chờ ngày sau.
      const rewriteCap = Number(process.env.REVISION_REWRITES_PER_DAY ?? 4)
      if (rewritesToday >= rewriteCap) {
        results.push({
          project: project.code,
          note: `bỏ qua — đã viết lại revision ${rewritesToday}/${rewriteCap} lượt hôm nay (${dateKey} UTC) — hết trần ngân sách, chờ lượt ngày sau`,
        })
        continue
      }
      const prefix = `${revRoot}:${dateKey}:a${rewritesToday + 1}`
      try {
        // 1) collect_sources — câu hỏi TB chỉ định thì truy vấn theo chúng
        const collected = await runner.runStep("research:collect_sources", `${prefix}:collect`, async () => {
          const projForRetrieval =
            eff.questions.length > 0 ? { ...project, researchQuestions: eff.questions.map((q) => ({ q, type: "tb" })) } : project
          const sources = await collectSources(projForRetrieval, { jobId: runner.jobId })
          if (sources.length < 3) throw new Error(`chỉ retrieval được ${sources.length} nguồn — cần ≥ 3 (kho còn non hoặc truy vấn lệch)`)
          return { sources: sources as unknown as Record<string, unknown>[] }
        })
        if (!collected.result) throw new Error(`collect skip: ${collected.skipReason}`)
        const sources = collected.result.sources as unknown as RetrievedSource[]

        // 2) outline — thesis trả lời trực tiếp câu hỏi TB chỉ định (nếu có)
        const outlined = await runner.runStep("research:outline", `${prefix}:outline`, async () => {
          const outline = await makeOutline(project, sources, { questions: eff.questions })
          return outline as unknown as Record<string, unknown>
        })
        if (!outlined.result) throw new Error(`outline skip: ${outlined.skipReason}`)
        const outline = outlined.result as unknown as { thesis: string; sections: { heading: string; points: string[]; sourceRefs: number[] }[] }

        // 3) rewrite_en — cập nhật TRỰC TIẾP bài revision: giữ id/slug/cài đặt TB
        const drafted = await runner.runStep("research:rewrite_en", `${prefix}:draft`, async () => {
          const projForWriter =
            eff.questions.length > 0
              ? { ...project, researchQuestions: eff.questions.map((q) => ({ q, type: "tb" })) }
              : { ...project, researchQuestions: project.researchQuestions }
          const draft = await draftArticle(projForWriter, outline, sources, {
            lengthOverride: eff.lengthOverride,
            questions: eff.questions,
            angles: eff.angles,
            notes: rewriteNotes,
          })
          const writerRunId = await logAgentRun({
            agentRole: "writer",
            action: "rewrite_en",
            projectId: project.id,
            resultSummary: `Viết lại "${draft.title}" — ${draft.wordCount} từ, ${sources.length} nguồn${eff.lengthOverride ? " · khung TB tự chỉnh" : ""}${eff.notes ? " · theo ghi chú TB" : ""}${deficiencyNotes ? ` · theo ${prevReviews.length} nhận xét reviewer` : ""}`,
          })
          const embed = serializeEmbed(await embedOne(`${draft.title}\n${draft.subtitle}`, "passage"))
          await db.articleSource.deleteMany({ where: { articleId: revisionArt.id } })
          for (const claim of draft.claims) {
            const src = sources[claim.citationNo - 1]
            if (!src) continue
            await db.articleSource.create({
              data: {
                id: uuidv4(),
                articleId: revisionArt.id,
                sourceId: src.sourceId,
                citationNo: claim.citationNo,
                claimText: claim.claimText.slice(0, 500),
                roleInArg: claim.roleInArg?.slice(0, 200),
              },
            })
          }
          await db.article.update({
            where: { id: revisionArt.id },
            data: {
              title: draft.title,
              summary: draft.subtitle || revisionArt.summary,
              writtenById: writerRunId,
              contentMd: draft.contentMd,
              wordCount: draft.wordCount,
              embed,
              status: "draft",
              contentVi: null,
              titleVi: null,
              contentViAt: null, // bản dịch preview cũ hết hiệu lực — TB duyệt lại sẽ dịch mới
              // FIX 06/12 — xoá danh sách cảnh báo kiểm định cũ: lượt viết lại sẽ
              // được fact_check lại từ đầu; cảnh báo mới (nếu còn) được ghi lại —
              // không để danh sách cũ tồn tại mãi khiến ghi chú viết lại lặp vô hạn.
              settings: { ...((revisionArt.settings as Record<string, unknown>) ?? {}), factcheckWarnings: null },
            },
          })
          return {
            articleId: revisionArt.id,
            title: draft.title,
            wordCount: draft.wordCount,
            lengthVerdict: draft.lengthCheck.verdict,
            viLeak: draft.hasVietnamese,
            claims: draft.claims.length,
          }
        })
        if (!drafted.result) throw new Error(`rewrite skip: ${drafted.skipReason}`)
        // MODULE Ý TƯỞNG — trích câu hỏi mở từ bản viết lại (best-effort, không chặn bài)
        try {
          await runner.runStep("research:extract_ideas", `${prefix}:ideas`, async () => {
            const created = await extractIdeasFromArticle(revisionArt.id)
            return { ideas: created }
          })
        } catch {
          /* Ý tưởng thất bại không được làm hỏng chuỗi bài */
        }
        results.push({
          project: project.code,
          mode: "revision-rewrite",
          ...(await finishArticleChain(runner, project, {
            articleId: revisionArt.id,
            prefix,
            wordCount: drafted.result.wordCount as number,
            lengthOverride: eff.lengthOverride,
            viLeak: drafted.result.viLeak as boolean,
          })),
        })
      } catch (e) {
        results.push({ project: project.code, mode: "revision-rewrite", error: (e as Error).message })
      }
      continue
    }

    // FIX 06/12 (TB chỉ thị sau đợt 10 bài trùng 05/12): đề tài ĐÃ CÓ bài hoàn tất
    // (chờ cổng/duyệt/đăng) thì KHÔNG tự viết bài mới — agent không biết bài cũ đã
    // viết gì nên lặp lại nội dung (vụ 12 bài pending_gate2 trùng 61 bài đã đăng
    // 05/12). Viết bài tiếp CHỈ khi TB chủ động đặt câu hỏi / góc khai thác mới
    // trong Cài đặt đề tài (questions/angles) — hoặc bài đang revision (nhánh trên).
    const projEff = effectiveWriterSettings(project.settings)
    const hasCompleted = articles.some((a) => ["pending_gate2", "approved", "scheduled", "published"].includes(a.status))
    if (hasCompleted && projEff.questions.length === 0 && projEff.angles.length === 0) {
      results.push({
        project: project.code,
        note: "bỏ qua — đề tài đã có bài hoàn tất; viết bài tiếp cần TB đặt câu hỏi/góc khai thác mới trong Cài đặt đề tài (chống lặp bài)",
      })
      continue
    }
    const prefix = `research:${project.code}:a${articles.length + 1}`
    // UI-28 · BB 27 — CÀI ĐẶT ĐỀ TÀI (dialog Cài đặt tại Cổng 1): TB chỉ đạo truy vấn
    // nguồn theo câu hỏi, dàn ý, khung số từ, ý khai thác + ghi chú cho Writer —
    // áp cho mỗi bài MỚI của đề tài (bài revision vẫn theo spec riêng của bài đó)
    try {
      // 1) collect_sources — GraphRAG 2 tầng (câu hỏi TB chỉ định thì truy vấn theo chúng)
      const collected = await runner.runStep("research:collect_sources", `${prefix}:collect`, async () => {
        const projForRetrieval =
          projEff.questions.length > 0
            ? { ...project, researchQuestions: projEff.questions.map((q) => ({ q, type: "tb" })) }
            : project
        const sources = await collectSources(projForRetrieval, { jobId: runner.jobId })
        if (sources.length < 3) throw new Error(`chỉ retrieval được ${sources.length} nguồn — cần ≥ 3 (kho còn non hoặc truy vấn lệch)`)
        return { sources: sources as unknown as Record<string, unknown>[] }
      })
      if (!collected.result) throw new Error(`collect_sources skip: ${collected.skipReason}`)
      const sources = collected.result.sources as unknown as RetrievedSource[]

      // 2) outline — thesis trả lời trực tiếp câu hỏi TB chỉ định (nếu có)
      const outlined = await runner.runStep("research:outline", `${prefix}:outline`, async () => {
        const outline = await makeOutline(project, sources, { questions: projEff.questions })
        return outline as unknown as Record<string, unknown>
      })
      if (!outlined.result) throw new Error(`outline skip: ${outlined.skipReason}`)
      const outline = outlined.result as unknown as { thesis: string; sections: { heading: string; points: string[]; sourceRefs: number[] }[] }

      // 3) draft_en — tạo bài, claims mapping claim ↔ nguồn (theo spec đề tài TB đã đặt)
      const drafted = await runner.runStep("research:draft_en", `${prefix}:draft`, async () => {
        const projForWriter =
          projEff.questions.length > 0
            ? { ...project, researchQuestions: projEff.questions.map((q) => ({ q, type: "tb" })) }
            : { ...project, researchQuestions: project.researchQuestions }
        const draft = await draftArticle(projForWriter, outline, sources, {
          lengthOverride: projEff.lengthOverride,
          questions: projEff.questions,
          angles: projEff.angles,
          notes: projEff.notes,
        })
        const writerRunId = await logAgentRun({
          agentRole: "writer",
          action: "draft_en",
          projectId: project.id,
          resultSummary: `"${draft.title}" — ${draft.wordCount} từ, ${sources.length} nguồn${projEff.lengthOverride ? " · khung TB tự chỉnh" : ""}${projEff.notes ? " · theo ghi chú TB" : ""}`,
        })
        let slug = slugify(draft.title)
        if (await db.article.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36).slice(-4)}`
        const embed = serializeEmbed(await embedOne(`${draft.title}\n${draft.subtitle}`, "passage")) // rubric #6: 1 vector/bài
        const article = await db.article.create({
          data: {
            id: uuidv4(),
            projectId: project.id,
            title: draft.title,
            slug,
            summary: draft.subtitle || (draft.contentMd.match(/^([^#].{40,240})/m)?.[1] ?? "").slice(0, 240),
            tier: tierOf(project.productType),
            lang: "en",
            writtenById: writerRunId,
            status: "draft",
            githubPath: `articles/${project.code}/${slug}.md`,
            contentMd: draft.contentMd,
            wordCount: draft.wordCount,
            embed,
            // Cờ lĩnh vực (tab Blogger) — mặc định theo domain đề tài, TB chỉnh tại Cổng 2
            categories: [project.domain],
          },
        })
        for (const claim of draft.claims) {
          const src = sources[claim.citationNo - 1]
          if (!src) continue
          await db.articleSource.create({
            data: {
              id: uuidv4(),
              articleId: article.id,
              sourceId: src.sourceId,
              citationNo: claim.citationNo,
              claimText: claim.claimText.slice(0, 500),
              roleInArg: claim.roleInArg?.slice(0, 200),
            },
          })
        }
        return {
          articleId: article.id,
          title: draft.title,
          wordCount: draft.wordCount,
          lengthVerdict: draft.lengthCheck.verdict,
          viLeak: draft.hasVietnamese,
          claims: draft.claims.length,
        }
      })
      if (!drafted.result) throw new Error(`draft skip: ${drafted.skipReason}`)
      const articleId = drafted.result.articleId as string

      // FIX 06/12 — SO TRÙNG CƠ KHÍ (lớp 2): embed bài mới vs embed các bài đã hoàn
      // tất CÙNG đề tài — cosine cao (cùng luận điểm) → xoá nháp ngay, không đưa
      // vào chuỗi chấm/đóng gói. Bảo hiểm cho trường hợp TB đã đặt câu hỏi mới
      // nhưng Writer vẫn quay về nội dung bài cũ (embed đã có sẵn theo rubric #6:
      // 1 vector/bài, serialize trong step draft_en).
      const dupChecked = await runner.runStep("research:dupcheck", `${prefix}:dupcheck`, async () => {
        const mine = await db.article.findUnique({ where: { id: articleId }, select: { embed: true } })
        const myVec = parseEmbed(mine?.embed)
        const siblings = await db.article.findMany({
          where: {
            projectId: project.id,
            id: { not: articleId },
            parentArticleId: null,
            status: { in: ["pending_gate2", "approved", "scheduled", "published"] },
          },
          select: { id: true, title: true, embed: true },
        })
        let maxSim = 0
        let vsTitle: string | null = null
        if (myVec) {
          for (const s of siblings) {
            const v = parseEmbed(s.embed)
            if (!v) continue
            const sim = cosine(myVec, v)
            if (sim > maxSim) {
              maxSim = sim
              vsTitle = s.title
            }
          }
        }
        const maxR = Math.round(maxSim * 100) / 100
        if (myVec && maxSim >= 0.86 && vsTitle) {
          await db.article.delete({ where: { id: articleId } }) // cascade: ArticleSource/Review/PublishSchedule/ArticleMetric
          return { duplicate: true, maxSim: maxR, vsTitle }
        }
        return { duplicate: false, maxSim: maxR }
      })
      if (!dupChecked.result) throw new Error(`dupcheck skip: ${dupChecked.skipReason}`)
      const dupRes = dupChecked.result as unknown as { duplicate: boolean; maxSim: number; vsTitle?: string }
      if (dupRes.duplicate) {
        results.push({
          project: project.code,
          note: `hủy nháp trùng — cosine ${dupRes.maxSim} vs bài cũ "${dupRes.vsTitle}" (so trùng cơ khí lớp 2)`,
        })
        continue
      }

      // MODULE Ý TƯỞNG — câu hỏi mở sống ở module, không còn cuối bài (TB 16/11)
      try {
        await runner.runStep("research:extract_ideas", `${prefix}:ideas`, async () => {
          const created = await extractIdeasFromArticle(articleId)
          return { ideas: created }
        })
      } catch {
        /* trích ý tưởng thất bại không được làm hỏng chuỗi bài */
      }

      // 3b→6) khung độ dài + thuần EN → fact_check → review → gate2_package (chuỗi chung BB 27)
      results.push({
        project: project.code,
        ...(await finishArticleChain(runner, project, {
          articleId,
          prefix,
          wordCount: drafted.result.wordCount as number,
          lengthOverride: projEff.lengthOverride,
          viLeak: drafted.result.viLeak as boolean,
        })),
      })
    } catch (e) {
      results.push({ project: project.code, error: (e as Error).message })
    }
  }
  return { processed: results }
}

// ─────────────────────────── REVIEW (09:00) — lưới an toàn cho bài kẹt/chưa chấm ───────────────────────────
async function phaseReview(runner: StepRunner): Promise<PhaseSummary> {
  const articles = await db.article.findMany({
    where: { status: { in: ["draft", "citation_checked", "board_review"] }, parentArticleId: null },
    take: 2,
  })
  const results: Record<string, unknown>[] = []
  for (const article of articles) {
    try {
      const out = await runner.runStep(`review:${article.slug}`, `review:${article.id}:${new Date().toISOString().slice(0, 10)}`, async () => {
        const r = await editorialReview(article.id)
        const rubric = await loadRubric()
        const pass = isPass(r.avg, undefined) && r.pass
        if (pass) {
          // UI-ILL · BB 28 — minh hoạ trước khi lên Cổng 2 (best-effort, không chặn)
          try {
            await illustrateArticle(article.id)
          } catch {
            // ảnh là best-effort — bài vẫn lên cổng
          }
          await db.article.update({ where: { id: article.id }, data: { status: "pending_gate2" } })
          // FIX 05/12 — upsert chống trùng hàng (đồng bộ gate2_package của chuỗi research)
          await upsertGate2Pending(article.id, `REVIEW phase đóng gói — avg ${r.avg}/10`)
          // AUTO-VI (chỉ thị TB 28/11) — đồng bộ gate2_package của chuỗi research:
          // bài đạt ≥ 8 lên Cổng 2 qua lưới an toàn cũng tự mở job dịch VI
          // (29/11 — không còn bước soát: VI-REVIEWER đã bỏ theo chỉ thị TB).
          try {
            await startViTranslationJob(article.id)
          } catch {
            /* best-effort — TB bấm Song ngữ là chạy tay */
          }
        } else {
          await db.article.update({ where: { id: article.id }, data: { status: "revision" } })
        }
        return { avg: r.avg, pass }
      })
      results.push({ article: article.title, ...(out.result ?? { skipped: out.skipReason }) })
    } catch (e) {
      results.push({ article: article.title, error: (e as Error).message })
    }
  }
  return { reviewed: results }
}

// ─────────────────────────── PUBLISH (15:00) ───────────────────────────
async function phasePublish(runner: StepRunner): Promise<PhaseSummary> {
  const results: Record<string, unknown>[] = []

  // 1) Bài vừa được TB duyệt Cổng 2 (approved): dịch VN → lên kế hoạch
  const approved = await db.article.findMany({ where: { status: "approved", parentArticleId: null } })
  for (const article of approved) {
    try {
      const project = article.projectId ? await db.project.findUnique({ where: { id: article.projectId } }) : null
      // translate — bản dịch VN cho Blogger (BB 29: KHÔNG nhúng canonical chéo chết —
      // canonical Medium chỉ gắn lúc đăng khi bài Medium thật sự đã live, xem adapters)
      const translated = await runner.runStep(`publish:${article.slug}:translate`, `publish:${article.id}:translate`, async () => {
        const existing = await db.article.findFirst({ where: { parentArticleId: article.id, lang: "vi" } })
        if (existing) return { viArticleId: existing.id, title: existing.title }
        // AUTO-VI (TB 28/11): nếu job dịch tự động (mở lúc bài lên Cổng 2) còn
        // đang chạy → ĐỢI nó xong rồi tái dùng cache, không dịch song song 2 lần.
        for (let i = 0; i < 180 && getViJob(article.id)?.running; i++) {
          await new Promise((r) => setTimeout(r, 5000))
        }
        // đổi contentMd (revision) xoá contentVi → đọc lại trạng thái MỚI NHẤT
        const fresh = (await db.article.findUnique({ where: { id: article.id } })) ?? article
        const cacheFresh = !!(fresh.contentVi && fresh.titleVi)
        let t: { title: string; contentMd: string }
        if (cacheFresh) {
          t = { title: fresh.titleVi!, contentMd: fresh.contentVi! }
        } else {
          t = await translateArticle({
            projectId: article.projectId ?? "",
            title: article.title,
            contentMd: article.contentMd ?? "",
            canonicalUrl: null,
          })
          // 29/11 — VI-REVIEWER đã bỏ (chỉ thị TB — tiết kiệm token): bản dịch
          // sinh tại pha đăng KHÔNG soát tự động nữa; TB biên tập trực tiếp qua
          // vi-edit tại Cổng 2 nếu muốn chỉnh.
          await db.article.update({
            where: { id: article.id },
            data: { contentVi: t.contentMd, titleVi: t.title, contentViAt: new Date() },
          })
        }
        const viArticle = await db.article.create({
          data: {
            id: uuidv4(),
            projectId: article.projectId,
            title: t.title,
            slug: `${article.slug}-vi`,
            summary: article.summary,
            tier: article.tier,
            lang: "vi",
            parentArticleId: article.id,
            status: "approved",
            githubPath: `articles/${project?.code ?? "ts"}/${article.slug}-vi.md`,
            contentMd: t.contentMd,
            wordCount: article.wordCount,
            // Cờ lĩnh vực kế thừa nguyên bản bài EN — 2 bài vào đúng cùng tab
            categories: article.categories ?? undefined,
          },
        })
        await logAgentRun({
          agentRole: "translator",
          action: "translate_en_vi",
          projectId: article.projectId,
          resultSummary: `Bản dịch VN cho "${article.title}"${cacheFresh ? " (tái dùng bản TB đã duyệt đọc)" : ""}`,
        })
        return { viArticleId: viArticle.id, title: t.title }
      })
      if (!translated.result) throw new Error(`translate skip: ${translated.skipReason}`)
      const viArticleId = translated.result.viArticleId as string

      // plan — Medium (EN) + Blogger CẢ HAI bản EN & VI ngay khi TB duyệt Cổng 2
      // (BB 29 — 2 chế độ xem EN/VI trên Blogger: mỗi bài lên blog ở cả hai
      // ngôn ngữ, dán nhãn English/Tiếng Việt, thanh chuyển ngôn ngữ chéo;
      // thứ tự EN trước VI để bản VI gắn link bản EN — bản EN được vá ngược sau)
      const planned = await runner.runStep(`publish:${article.slug}:plan`, `publish:${article.id}:plan`, async () => {
        const now = new Date()
        const hasSchedule = async (platform: "medium" | "blogger", aid: string) =>
          !!(await db.publishSchedule.findFirst({ where: { articleId: aid, platform } }))
        let did = false
        if (!(await hasSchedule("medium", article.id))) {
          await db.publishSchedule.create({
            data: { id: uuidv4(), articleId: article.id, platform: "medium", plannedAt: now, status: "planned", note: "Bài gốc EN — Medium trước (BB 10, chờ MEDIUM_TOKEN)" },
          })
          did = true
        }
        if (!(await hasSchedule("blogger", article.id))) {
          await db.publishSchedule.create({
            data: { id: uuidv4(), articleId: article.id, platform: "blogger", plannedAt: now, status: "planned", note: "Bản EN — chế độ xem English trên Blogger (BB 29)" },
          })
          did = true
        }
        if (!(await hasSchedule("blogger", viArticleId))) {
          await db.publishSchedule.create({
            data: { id: uuidv4(), articleId: viArticleId, platform: "blogger", plannedAt: now, status: "planned", note: "Bản dịch VN — chế độ xem Tiếng Việt trên Blogger, thanh chuyển ngôn ngữ chéo bản EN (BB 29)" },
          })
          did = true
        }
        if (did) await db.article.update({ where: { id: article.id }, data: { status: "scheduled" } })
        return { scheduled: did, at: now.toISOString() }
      })
      results.push({ article: article.title, ...(planned.result ?? { skipped: planned.skipReason }) })
    } catch (e) {
      results.push({ article: article.title, error: (e as Error).message })
    }
  }

  // 2) Đến hạn → đăng (dry-run mặc định)
  const now = new Date()
  const duePlanned = await db.publishSchedule.findMany({
    where: { status: "planned", plannedAt: { lte: now } },
    orderBy: { plannedAt: "asc" },
    take: 10,
  })
  // FIX rà soát 11/2026 — BÙ ĐĂNG THẬT: khi TB TẮT dry-run (chế độ live), các
  // schedule từng dry-run (status "published" + note DRY-RUN — chưa từng gọi
  // API thật) và các schedule kẹt "Chưa kết nối" được đăng lại THẬT ở lượt này.
  // Sau khi đăng thật, note thay bằng chi tiết thật → không lặp lại (idempotent).
  const dueRelay = config.publishDryRun
    ? []
    : await db.publishSchedule.findMany({
        where: {
          OR: [
            { status: "published", note: { startsWith: "DRY-RUN" } },
            { status: "blocked", note: { startsWith: "Chưa kết nối" } },
          ],
        },
        orderBy: { plannedAt: "asc" },
        take: 10,
      })
  const due = [...duePlanned, ...dueRelay]
  for (const item of due) {
    try {
      // relay (đăng bù) dùng step key riêng :live — không bị idempotent skip
      // vì step dry-run cũ đã done với key :send
      const stepKey = item.status === "planned" ? `publish:${item.id}:send` : `publish:${item.id}:live`
      const out = await runner.runStep(`publish:${item.platform}:${item.id}`, stepKey, async () => {
        const outcome = item.platform === "medium" ? await publishToMedium(item.articleId) : await publishToBlogger(item.articleId)
        if (outcome.ok) {
          await db.publishSchedule.update({
            where: { id: item.id },
            data: {
              status: "published",
              publishedAt: new Date(),
              remoteId: outcome.remoteId ?? null,
              canonicalUrl: outcome.canonicalUrl ?? null,
              note: outcome.dryRun ? "DRY-RUN: render outbox — chưa đăng thật (chờ token, BB 23.4)" : outcome.detail,
            },
          })
          await db.article.update({ where: { id: item.articleId }, data: { status: "published", publishedAt: new Date() } })
        } else {
          await db.publishSchedule.update({
            where: { id: item.id },
            data: { status: "blocked", note: outcome.blockedReason === "missing_translation" ? "Thiếu bản dịch VN — pipeline sẽ dịch ở lượt sau (BB 23.2)" : outcome.detail },
          })
        }
        return outcome as unknown as Record<string, unknown>
      })
      results.push({ schedule: item.id, platform: item.platform, ...(out.result ?? { skipped: out.skipReason }) })
    } catch (e) {
      results.push({ schedule: item.id, platform: item.platform, error: (e as Error).message })
    }
  }
  return { published: results }
}

// ─────────────────────────── CONSOLIDATE (23:00) ───────────────────────────
async function phaseConsolidate(runner: StepRunner): Promise<PhaseSummary> {
  const dateKey = new Date().toISOString().slice(0, 10)
  // 1) rà nguồn >6 tháng (BB mục 7 ③) — cờ kiểm định lại
  const recheck = await runner.runStep("consolidate:recheck_sources", `consolidate:recheck:${dateKey}`, async () => {
    const r = await recheckStaleSources(runner, 10)
    return r as unknown as Record<string, unknown>
  })
  // 2) tổng hợp episodic → semantic (BB 5.3 hậu kiểm): bài học agent hôm nay → node theme tầng DOMAIN
  const memory = await runner.runStep("consolidate:memory", `consolidate:memory:${dateKey}`, async () => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const runs = await db.agentRun.findMany({ where: { createdAt: { gte: since } }, take: 40 })
    if (runs.length === 0) return { runs: 0, themes: [] as string[] }
    const digest = runs.map((r) => `[${r.agentRole}] ${r.action}: ${r.resultSummary ?? ""}`).join("\n")
    const out = await llmJson<{ themes: { label: string; note: string }[] }>({
      jsonMode: true,
      messages: [
        {
          role: "assistant",
          content:
            "Bạn là CONSOLIDATOR của The Source. Tổng hợp nhật ký agent hôm nay thành 1–3 chủ đề/bài học dài hạn (semantic memory) cho kho tri thức ML × Xã hội. " +
            'Trả JSON {"themes":[{"label":"chủ đề ngắn","note":"bài học 1–2 câu"}]}',
        },
        { role: "user", content: digest.slice(0, 6000) },
      ],
    })
    const themes: string[] = []
    for (const t of out.themes ?? []) {
      if (!t.label) continue
      const label = t.label.slice(0, 90)
      const refId = `theme:${slugify(label)}`
      const existing = await db.graphNode.findFirst({ where: { namespace: "domain", kind: "theme", refId } })
      const embed = serializeEmbed(await embedOne(`${label}\n${t.note}`, "passage"))
      if (!existing) {
        await db.graphNode.create({
          data: {
            id: uuidv4(),
            namespace: "domain",
            domain: "social",
            kind: "theme",
            label,
            refId,
            scopeKey: `domain:social`,
            embed,
            props: { note: t.note, source: "nightly-consolidation" },
          },
        })
      } else {
        await db.graphNode.update({
          where: { id: existing.id },
          data: { embed, props: { note: t.note, source: "nightly-consolidation" } },
        })
      }
      themes.push(label)
    }
    await logAgentRun({
      agentRole: "consolidator",
      action: "nightly_consolidation",
      resultSummary: `Tổng hợp ${runs.length} agent_runs → ${themes.length} theme node`,
    })
    return { runs: runs.length, themes }
  })
  // 3) GraphRAG Phase 2 — Leiden community detection: gom đồ thị thành cộng đồng,
  //    tóm tắt + embed → bật truy vấn toàn cục cho Researcher (câu hỏi rộng)
  const communities = await runner.runStep("consolidate:communities", `consolidate:communities:${dateKey}`, async () => {
    const r = await detectCommunities()
    await logAgentRun({
      agentRole: "consolidator",
      action: "leiden_communities",
      resultSummary: `${r.communities} cộng đồng / ${r.scopes} scope · modularity ${r.modularity} · ${r.assignedNodes} node · ${r.durationMs}ms`,
    })
    return r as unknown as Record<string, unknown>
  })
  // 4) P2 (RB 6) — digest 2 tầng mini-RAPTOR: mỗi domain top ≤ 20 cộng đồng →
  //    1 tóm tắt domain + 1 tóm tắt toàn cục; ≤ 5 LLM call/đêm KHÔNG tính budget
  //    project — đếm call riêng vào JobStep output (RB 6)
  const digest = await runner.runStep("consolidate:domain_digest", `consolidate:digest:${dateKey}`, async () => {
    const r = await computeDomainDigests()
    return r as unknown as Record<string, unknown>
  })
  // 5) pgvector sync — nạp vector cho node mới hôm nay vào cột vec (HNSW)
  const vecsync = await runner.runStep("consolidate:vector_sync", `consolidate:vector:${dateKey}`, async () => {
    const r = await syncVectorColumn()
    return r as unknown as Record<string, unknown>
  })
  // 6) RB 8.4 — dọn log RetrievalEval quá 30 ngày (retention kho đánh giá retrieval)
  const evalRetention = await runner.runStep("consolidate:eval_retention", `consolidate:evalret:${dateKey}`, async () => {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const r = await db.retrievalEval.deleteMany({ where: { createdAt: { lt: cutoff } } })
    return { deleted: r.count }
  })
  // 7) K2 (04/12 — đánh giá kiến trúc) — GOLDEN EVAL HÀNG TUẦN: chạy lại bộ 50 câu
  // qrels trên kho hiện tại (TIER 0–1 thuần, 0 LLM call) → RetrievalEval kind=golden
  // + baseline MD. Trước đây chỉ chạy tay khi nhớ ra — giờ có nhịp định kỳ: step
  // idempotent theo TUẦN ISO (mỗi tuần tối đa 1 lượt, lượt consolidate nào trong
  // tuần đó cũng khởi động; các lượt sau trong cùng tuần skip ↷).
  const goldenEval = await runner.runStep("consolidate:golden_eval", `consolidate:golden:${isoYearWeek()}`, async () => {
    const g = await runGoldenEval()
    await logAgentRun({
      agentRole: "evaluator",
      action: "golden_eval",
      resultSummary: `Golden ${g.graded} câu · relevance@6 v1 ${(g.v1.rel6 * 100).toFixed(1)}% → v2 ${(g.v2.rel6 * 100).toFixed(1)}% · ${g.rowsNew} dòng RetrievalEval · ${Math.round(g.durationMs / 1000)}s${g.reportPath ? ` · ${g.reportPath}` : " · báo cáo MD: ghi không được (số liệu vẫn trong DB)"}`,
    })
    return g as unknown as Record<string, unknown>
  })
  // 8) thống kê kho
  const stats = {
    sources: await db.source.count(),
    nodes: await db.graphNode.count(),
    edges: await db.graphEdge.count(),
    articles: await db.article.count(),
    communities: await db.graphCommunity.count(),
  }
  return { recheck: recheck.result, memory: memory.result, communities: communities.result, digest: digest.result, vectorSync: vecsync.result, evalRetention: evalRetention.result, goldenEval: goldenEval.result, stats }
}

// ─────────────────────────── DISPATCH ───────────────────────────
export async function runPhase(phase: PhaseName, opts?: { projectId?: string }): Promise<{ jobId: string; phase: string; summary: PhaseSummary }> {
  const jobId = await db.job.create({
    data: { id: uuidv4(), jobType: phase, projectId: opts?.projectId, status: "running" },
  }).then((j) => j.id)
  const runner = await makeRunner(jobId, phase)
  try {
    let summary: PhaseSummary
    switch (phase) {
      case "ingest":
        summary = await phaseIngest(runner)
        break
      case "scout":
        summary = await phaseScout(runner)
        break
      case "research":
        summary = await phaseResearch(runner, opts?.projectId)
        break
      case "review":
        summary = await phaseReview(runner)
        break
      case "publish":
        summary = await phasePublish(runner)
        break
      case "consolidate":
        summary = await phaseConsolidate(runner)
        break
    }
    await runner.finishJob(summary)
    return { jobId, phase, summary }
  } catch (e) {
    await runner.failJob((e as Error).message)
    return { jobId, phase, summary: { error: (e as Error).message } }
  }
}
