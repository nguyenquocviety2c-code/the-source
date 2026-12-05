// GET /api/gates — Hàng chờ duyệt 3 cổng (BB 9.2 ⭐) · POST — TB phán quyết
// Nhịp triển khai hằng ngày: P3 RESEARCH 06:30 (bài duyệt Cổng 1 → chuỗi viết)
// · P4 REVIEW 09:00 (lưới an toàn bài kẹt) · P6 PUBLISH 15:00 (bài duyệt Cổng 2 → đăng).
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { guardApi } from "@/lib/auth"
import { runPhase } from "@/lib/pipeline/phases"
import { assignArticleToBookChapter, describeAssignMode } from "@/lib/book-assignment"
import { doiUrl } from "@/lib/research/doi"
import { normalizeSettingsForUi, effectiveWriterSettings } from "@/lib/article-settings"
import { parseCategories, CATEGORY_KEYS } from "@/lib/labels"
import { sanitizeArticleMd } from "@/lib/article-sanitize"
import { uuidv4 } from "@/lib/ids"
import type { ArticleCard, CharterCard, GatesResponse, ClaimCard } from "@/lib/types"

export const dynamic = "force-dynamic"

async function loadGate1(): Promise<CharterCard[]> {
  const pendings = await db.gateDecision.findMany({
    where: { gate: 1, decision: "pending" },
    orderBy: { createdAt: "asc" },
  })
  // FIX 05/12 — khử trùng phòng thủ: nếu cùng đề tài có nhiều hàng pending (hàng
  // rác từ script/lỗi lịch sử) chỉ giữ hàng MỚI NHẤT — tránh Cổng 1 render 2 thẻ
  // cùng charter (React duplicate key projectId). Map ghi đè theo thứ tự asc →
  // hàng sau (mới hơn) thắng.
  const latestPerEntity = new Map<string, (typeof pendings)[number]>()
  for (const d of pendings) latestPerEntity.set(d.entityId, d)
  // 29/11 — hàng Cổng 1 đã lên ~140 charter (duyệt hàng loạt ý tưởng RAG vào sách)
  // → findUnique TỪNG charter (N+1) chậm ~30s. Batch 1 findMany theo id-in thay thế.
  const projects = await db.project.findMany({
    where: { id: { in: pendings.map((d) => d.entityId) } },
    include: {
      book: { select: { id: true, title: true } },
      chapter: { select: { id: true, title: true } },
    },
  })
  const byId = new Map(projects.map((p) => [p.id, p]))
  const out: CharterCard[] = []
  for (const d of latestPerEntity.values()) {
    const p = byId.get(d.entityId)
    if (!p) continue
    // UI-28 — cài đặt đề tài (dialog Cài đặt tại Cổng 1): trả bản chuẩn hoá để
    // dialog prefill đúng (chưa lưu → mặc định tier + câu hỏi charter của Scout)
    const cs = normalizeSettingsForUi(p.settings, {
      tier: p.productType,
      researchQuestions: (p.researchQuestions as { q: string }[]) || [],
      contentMd: null, // đề tài chưa có bài — ý khai thác prefill rỗng, TB tự thêm
    })
    out.push({
      projectId: p.id,
      code: p.code,
      title: p.title,
      domain: p.domain,
      charterNote: p.charterNote,
      researchQuestions: (p.researchQuestions as { q: string; type: string }[]) || [],
      scopeIn: p.scopeIn,
      scopeOut: p.scopeOut,
      keywords: (p.keywords as string[]) || [],
      productType: p.productType,
      seedSources: (p.seedSources as CharterCard["seedSources"]) || [],
      milestones: (p.milestones as CharterCard["milestones"]) || [],
      llmBudget: p.llmBudget,
      llmUsed: p.llmUsed,
      createdAt: p.createdAt.toISOString(),
      gate: { decision: d.decision, note: d.note, decidedAt: d.decidedAt?.toISOString() ?? null },
      settings: {
        savedAt: cs.savedAt || null,
        lengthMin: cs.lengthMin,
        lengthMax: cs.lengthMax,
        questions: cs.questions,
        angles: cs.angles,
        notes: cs.notes,
      },
      book: p.book ? { id: p.book.id, title: p.book.title } : null,
      chapter: p.chapter ? { id: p.chapter.id, title: p.chapter.title } : null,
    })
  }
  return out
}

export async function loadArticleCard(articleId: string): Promise<ArticleCard | null> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      project: true,
      reviews: true,
      sources: { include: { source: true } },
      writerRun: true,
    },
  })
  if (!article) return null
  const reviews = [...article.reviews].sort((a, b) => a.reviewer.localeCompare(b.reviewer))
  const claims: ClaimCard[] = article.sources
    .sort((a, b) => a.citationNo - b.citationNo)
    .map((link) => ({
      citationNo: link.citationNo,
      claimText: link.claimText,
      roleInArg: link.roleInArg,
      sourceTitle: link.source.title,
      doi: link.source.doi,
      doiUrl: doiUrl(link.source.doi),
      venue: link.source.venue,
      pubYear: link.source.pubDate?.getUTCFullYear() ?? null,
      trustScore: link.source.trustScore,
      retracted: link.source.retracted,
      sourceKind: link.source.sourceKind,
    }))
  const avgScore = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.total, 0) / reviews.length) * 100) / 100 : null
  // BB 27 — cài đặt riêng bài (dialog Cài đặt tại Cổng 2): luôn trả bản chuẩn hoá.
  // UI-28 — TB đã lưu cài đặt ĐỀ TÀI ở Cổng 1 thì chúng là prefill mặc định cho bài
  const csEff = effectiveWriterSettings(article.project?.settings)
  const fallbackQuestions =
    csEff.questions.length > 0 ? csEff.questions.map((q) => ({ q })) : ((article.project?.researchQuestions as { q: string }[]) || [])
  // SANITIZE 17/11 (chỉ thị TB): TB không bao giờ thấy caption ảnh AI + mục AI
  // disclosure trong dialog đọc — kể cả bài sinh trước ngày bỏ 2 phần này.
  // FIX 23/11: lột thêm fence "```markdown" wrapper (bài RAGS-01 từng hiện
  // Markdown thô ở Cổng 2) — bảo hiểm cho bài sinh TRƯỚC lớp vá Writer.
  const cleanContent = sanitizeArticleMd(article.contentMd || "").contentMd
  const settings = normalizeSettingsForUi(article.settings, {
    tier: article.tier || "quick",
    researchQuestions: fallbackQuestions,
    contentMd: cleanContent,
  })
  // K3 (04/12) — tóm tắt kiểm định cơ khí từ lần fact_check gần nhất (lưu trong
  // article.settings.factcheck bởi factcheck.ts). Chuẩn hoá khoan dung — dữ liệu
  // cũ/hỏng → null (UI hiển thị "chưa có").
  const fcRaw = (article.settings as Record<string, unknown> | null)?.factcheck as Record<string, unknown> | undefined
  const factcheck =
    fcRaw && typeof fcRaw === "object" && Number(fcRaw.claims) > 0
      ? {
          at: typeof fcRaw.at === "string" ? fcRaw.at : "",
          claims: Number(fcRaw.claims),
          pass: Number(fcRaw.pass) || 0,
          warn: Number(fcRaw.warn) || 0,
          fail: Number(fcRaw.fail) || 0,
          avgSupport: Number.isFinite(Number(fcRaw.avgSupport)) && fcRaw.avgSupport != null ? Number(fcRaw.avgSupport) : null,
        }
      : null
  return {
    articleId: article.id,
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    tier: article.tier,
    lang: article.lang,
    status: article.status,
    wordCount: article.wordCount,
    projectCode: article.project?.code ?? null,
    domain: article.project?.domain ?? null,
    // Cờ lĩnh vực (tab Blogger) — TB đã chỉnh tại Cổng 2 thì dùng đúng cờ;
    // chưa từng lưu thì prefill theo domain đề tài
    categories: (() => {
      const cats = parseCategories(article.categories)
      if (cats.length > 0) return cats
      const d = article.project?.domain
      return d && (CATEGORY_KEYS as readonly string[]).includes(d) ? [d] : []
    })(),
    createdAt: article.createdAt.toISOString(),
    contentPreview: cleanContent.slice(0, 700) + (cleanContent.length > 700 ? "…" : ""),
    // BB 25.3 — Cổng 2 là duyệt CUỐI trước khi đăng: TB phải đọc được TOÀN BÀI
    // (không chỉ preview 700 ký tự) trước khi phán quyết.
    contentMd: cleanContent,
    reviews: reviews.map((r) => ({
      reviewer: r.reviewer,
      total: r.total,
      verdict: r.verdict,
      scores: (r.scores as Record<string, unknown>) ?? {},
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    })),
    avgScore,
    claims,
    settings: {
      savedAt: settings.savedAt || null,
      lengthMin: settings.lengthMin,
      lengthMax: settings.lengthMax,
      questions: settings.questions,
      angles: settings.angles,
      notes: settings.notes,
    },
    writtenBy: article.writerRun
      ? { id: article.writerRun.id, role: article.writerRun.agentRole, action: article.writerRun.action, at: article.writerRun.createdAt.toISOString() }
      : null,
    factcheck,
  }
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const gate1 = await loadGate1()
    const pendings2 = await db.gateDecision.findMany({
      where: { gate: 2, decision: "pending" },
      orderBy: { createdAt: "asc" },
    })
    // FIX 05/12 — khử trùng phòng thủ theo bài: bài từng bị sinh 2 hàng pending
    // (đóng gói 04/12 + viết lại revision đóng gói 05/12, hàng cũ chưa ai quyết)
    // → GET trả 2 card cùng articleId → QueueScreen crash console "duplicate key
    // 69326344-…". Chỉ lấy hàng MỚI NHẤT của từng bài.
    const latest2 = new Map<string, (typeof pendings2)[number]>()
    for (const d of pendings2) latest2.set(d.entityId, d)
    const gate2: ArticleCard[] = []
    for (const d of latest2.values()) {
      const card = await loadArticleCard(d.entityId)
      if (card) gate2.push(card)
    }
    const payload: GatesResponse = {
      gate1,
      gate2,
      gate3: [], // Phase 2 — Book Binder + Cổng 3 (Leanpub, BB 2)
      gate3Note: "Cổng 3 (Sách) thuộc Phase 2 — Book Binder + Leanpub, nhịp 1–2 tháng/lần (BB 2, 3.11)",
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as {
    gate?: number
    entityId?: string
    decision?: "approve" | "reject" | "request_changes"
    note?: string
  }
  const gate = body.gate
  const entityId = body.entityId
  const decision = body.decision
  if (!gate || !entityId || !decision || !["approve", "reject", "request_changes"].includes(decision)) {
    return Response.json({ error: "gate/entityId/decision không hợp lệ" }, { status: 400 })
  }
  try {
    const effects: string[] = []
    const now = new Date()
    const existing = await db.gateDecision.findFirst({ where: { gate, entityId }, orderBy: { createdAt: "desc" } })
    const decisionRow = existing
      ? await db.gateDecision.update({
          where: { id: existing.id },
          data: { decision, note: body.note ?? existing.note, decidedAt: now, tbEditsDiff: body.note ? ({ tbNote: body.note } as Prisma.InputJsonValue) : undefined },
        })
      : await db.gateDecision.create({
          data: { id: uuidv4(), gate, entityId, decision, note: body.note, decidedAt: now },
        })
    // FIX 05/12 — đóng TẤT CẢ hàng pending còn sót của cùng entity, không chỉ hàng
    // mới nhất: hàng cũ sót lại (trùng bài từ lỗi đóng gói 2 lượt) từng giữ bài
    // hiển thị "ma" trong Cổng 1/2 sau khi TB đã phán quyết (GET chỉ list pending).
    await db.gateDecision.updateMany({
      where: { gate, entityId, decision: "pending", id: { not: decisionRow.id } },
      data: { decision, decidedAt: now },
    })

    if (gate === 1) {
      const project = await db.project.findUnique({ where: { id: entityId } })
      if (!project) return Response.json({ error: "Không tìm thấy project" }, { status: 404 })
      if (decision === "approve") {
        await db.project.update({ where: { id: project.id }, data: { status: "active", approvedAt: now } })
        effects.push(`Charter ${project.code} → DỰ ÁN ACTIVE — cron P3 RESEARCH 06:30 hằng ngày tự triển khai: thu thập nguồn → viết → chấm → đóng gói lên Cổng 2`)
      } else if (decision === "reject") {
        await db.project.update({ where: { id: project.id }, data: { status: "rejected" } })
        effects.push(`Charter ${project.code} từ chối`)
      } else {
        await db.project.update({ where: { id: project.id }, data: { charterNote: `${project.charterNote ?? ""}\n\nTB yêu cầu sửa: ${body.note ?? ""}`.trim() } })
        // FIX rà soát 11/2026 — RE-QUEUE: trước đây decision chuyển request_changes
        // làm charter BIẾN MẤT khỏi Cổng 1 vĩnh viễn (loadGate1 chỉ list pending,
        // Scout không tái tạo decision cho code đã có) → đề tài kẹt không đường
        // phán quyết lại. Giữ charter trong hàng chờ kèm ghi chú TB đã kèm trong
        // charterNote — TB xem lại và Duyệt/Từ chối khi đã sẵn sàng.
        const pendingRow = await db.gateDecision.findFirst({ where: { gate: 1, entityId, decision: "pending" }, orderBy: { createdAt: "desc" } })
        if (!pendingRow) {
          await db.gateDecision.create({
            data: {
              id: uuidv4(),
              gate: 1,
              entityId,
              decision: "pending",
              note: `[Yêu cầu sửa ${now.toLocaleString("vi-VN")}]: ${(body.note ?? "").slice(0, 300)}`,
            },
          })
        }
        effects.push(`Charter ${project.code} gác lại nhưng VẪN Ở Cổng 1 — ghi chú TB đã kèm trong charterNote, TB phán quyết lại khi đã chỉnh`)
      }
    } else if (gate === 2) {
      const article = await db.article.findUnique({ where: { id: entityId } })
      if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
      if (decision === "approve") {
        await db.article.update({ where: { id: article.id }, data: { status: "approved" } })
        effects.push(`Bài "${article.title}" → APPROVED — pha PUBLISH tự chạy nền NGAY (dịch VN → đăng Blogger khi đã kết nối) + cron P6 PUBLISH 15:00 hằng ngày rà lại bài duyệt chưa đăng (BB 10, 23.2)`)
        // SÁCH (29/11/2026 · TB chỉ thị) — duyệt Cổng 2 xong, ngoài việc đăng Blogger,
        // bài TỰ ĐỘNG vào chương cần thiết của cuốn sách mà đề tài được gán (chọn sẵn
        // ở Cổng 1 qua nút Dự án, hoặc agent tự chọn chương khớp chủ đề). Best-effort:
        // lỗi gán chương không chặn đăng bài.
        try {
          const assigned = await assignArticleToBookChapter(article.id)
          if (assigned) {
            effects.push(
              `Sách "${assigned.bookTitle}" — bài đã vào chương "${assigned.chapterTitle}" (${describeAssignMode(assigned.mode)})`,
            )
          }
        } catch (e) {
          console.error("tự gán chương sách sau duyệt Cổng 2:", e)
        }
        // fire-and-forget: pha publish (dịch + plan + đăng blogger đến hạn ngay + medium dry-run/live theo token)
        runPhase("publish").catch((err) => console.error("publish phase sau gate2 approve:", err))
      } else if (decision === "reject") {
        await db.article.update({ where: { id: article.id }, data: { status: "rejected" } })
        effects.push(`Bài "${article.title}" từ chối`)
      } else {
        // BB 27 — ghi chú phán quyết của TB được ghép vào cài đặt bài để Writer
        // nắm được yêu cầu sửa khi viết lại (revision-rewrite ở pha RESEARCH sau)
        const article = await db.article.findUnique({ where: { id: entityId } })
        if (article) {
          const prev = (article.settings as Record<string, unknown> | null) ?? null
          const prevNotes = typeof prev?.notes === "string" ? prev.notes : ""
          const merged = {
            ...prev,
            savedAt: new Date().toISOString(),
            notes: `${prevNotes ? prevNotes + "\n\n" : ""}[Yêu cầu sửa ${now.toLocaleString("vi-VN")}]: ${body.note ?? ""}`.slice(0, 4000),
          }
          await db.article.update({ where: { id: article.id }, data: { settings: merged, status: "revision", embed: article.embed } })
        }
        effects.push(`Bài chuyển REVISION — pipeline viết lại bài NÀY (giữ cài đặt TB) ở lượt research sau`)
      }
    }
    return Response.json({ ok: true, decisionId: decisionRow.id, effects })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
