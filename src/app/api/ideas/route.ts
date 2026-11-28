// MODULE Ý TƯỞNG — GET /api/ideas (danh sách + bộ đếm) · POST (TB thêm tay)
// · PATCH (đổi trạng thái / sửa / đổi phân loại) · DELETE (xoá). TB yêu cầu 16/11/2026.
// 22/11/2026 — phân loại lĩnh vực cụ thể (field): lọc theo field, đếm theo field,
// TB thêm tay chọn "Tự động" hoặc lĩnh vực cụ thể; đổi tay mọi lúc qua PATCH.
// 29/11/2026 — TB chỉ thị: ý tưởng ĐÃ THÀNH ĐỀ TÀI (status converted) phải BIẾN KHỎI
// module Ý tưởng hoàn toàn — nó đã chuyển thành đề tài (charter) ở Cổng 1, không còn
// là ý tưởng nữa. GET chỉ trả new|exploring|dismissed; PATCH vẫn nhận converted để
// thực thi hành động "Đã thành đề tài" (sinh charter → ý tưởng rơi khỏi danh sách).
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { uuidv4 } from "@/lib/ids"
import { IDEA_STATUSES, type IdeaStatus } from "@/lib/labels"
import { classifyIdeaField, isIdeaField } from "@/lib/idea-field"

export const dynamic = "force-dynamic"

export type IdeaCard = {
  id: string
  question: string
  context: string | null
  domain: string
  field: string
  status: string
  origin: string
  tags: string[]
  articleId: string | null
  articleTitle: string | null
  projectCode: string | null
  createdAt: string
}

async function listIdeas(): Promise<IdeaCard[]> {
  // Ý tưởng đã thành đề tài (converted) KHÔNG nằm ở đây nữa — theo dõi ở Hàng chờ
  // (Cổng 1) và màn Dự án. Module Ý tưởng chỉ còn mỏ đề tài chưa khai thác.
  const ideas = await db.idea.findMany({
    where: { status: { not: "converted" } },
    orderBy: { createdAt: "desc" },
    take: 400,
    include: {
      article: { select: { title: true } },
      project: { select: { code: true } },
    },
  })
  return ideas.map((i) => ({
    id: i.id,
    question: i.question,
    context: i.context,
    domain: i.domain,
    field: i.field,
    status: i.status,
    origin: i.origin,
    tags: Array.isArray(i.tags) ? (i.tags as string[]) : [],
    articleId: i.articleId,
    articleTitle: i.article?.title ?? null,
    projectCode: i.project?.code ?? null,
    createdAt: i.createdAt.toISOString(),
  }))
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  const ideas = await listIdeas()
  // converted không trả về — bộ đếm không cần slot này nữa (giữ để PATCH vẫn hợp lệ)
  const counts: Record<string, number> = { all: ideas.length, converted: 0 }
  for (const s of IDEA_STATUSES) if (s !== "converted") counts[s] = 0
  const fieldCounts: Record<string, number> = {}
  const domains = new Set<string>()
  for (const i of ideas) {
    counts[i.status] = (counts[i.status] ?? 0) + 1
    fieldCounts[i.field] = (fieldCounts[i.field] ?? 0) + 1
    domains.add(i.domain)
  }
  return NextResponse.json({ ideas, counts, fieldCounts, domains: [...domains] })
}

// TB thêm ý tưởng tay
export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => null)) as {
    question?: string
    context?: string
    domain?: string
    field?: string
    tags?: string[]
  } | null
  const question = (body?.question ?? "").trim()
  if (question.length < 15) {
    return NextResponse.json({ error: "Câu hỏi quá ngắn (≥ 15 ký tự)" }, { status: 400 })
  }
  const domain = ["formal", "life", "social", "applied"].includes(body?.domain ?? "") ? body!.domain! : "formal"
  const tags = (body?.tags ?? []).map((t) => String(t).toLowerCase().trim()).filter(Boolean).slice(0, 3)
  // Lĩnh vực cụ thể: TB chọn trong dialog, hoặc để "Tự động" — heuristic đoán
  // miễn phí từ chính câu hỏi + bối cảnh + nhãn (src/lib/idea-field.ts)
  const field = isIdeaField(body?.field)
    ? body!.field
    : classifyIdeaField({ question, context: body?.context ?? null, tags })
  const idea = await db.idea.create({
    data: {
      id: uuidv4(),
      question,
      context: (body?.context ?? "").trim() || null,
      domain,
      field,
      status: "new",
      origin: "tb",
      tags: tags.length > 0 ? tags : undefined,
    },
  })
  return NextResponse.json({ id: idea.id, field })
}

// ── "ĐÃ THÀNH ĐỀ TÀI" — sinh charter THẬT ở Cổng 1 (TB duyệt như đề tài Scout) ──
// Đóng vòng: quyết định trong module Ý tưởng được thực thi — charter IDEA-YYYY-MM
// vào hàng chờ Cổng 1, idea.convertedProjectId gắn 2 chiều để card luôn truy vết được.
// Đoán loại câu hỏi từ chính văn bản ý tưởng (chuẩn BB 26.1: hỏi vì sao/cơ chế).
function guessQuestionType(q: string): string {
  const s = q.toLowerCase()
  if (/(vì sao|tại sao|cơ chế|nguyên nhân|điều gì xảy ra nếu|why |mechanism)/.test(s)) return "nhân quả"
  if (/(khi nào|dự báo|tương lai|sẽ |forecast|predict)/.test(s)) return "dự báo"
  return "mô tả"
}

// Đổi trạng thái / sửa nội dung
export async function PATCH(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => null)) as {
    id?: string
    status?: string
    question?: string
    context?: string
    field?: string
    // SÁCH (29/11/2026) — khi bấm "Đã thành đề tài" có thể gán sẵn charter vào
    // cuốn sách (vd ý tưởng RAG → sách "Bản đồ các hệ thống RAG hiện đại"):
    // bài publish sau này tự vào chương phù hợp của sách ấy (book-assignment.ts)
    bookId?: string | null
  } | null
  if (!body?.id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 })
  const data: Record<string, string | null> = {}
  if (body.status) {
    if (!(IDEA_STATUSES as readonly string[]).includes(body.status)) {
      return NextResponse.json({ error: "Trạng thái không hợp lệ" }, { status: 400 })
    }
    data.status = body.status as IdeaStatus
  }
  if (typeof body.question === "string") data.question = body.question.trim()
  if (typeof body.context === "string") data.context = body.context.trim() || null
  // Đổi phân loại lĩnh vực cụ thể tay (menu trên card)
  if (typeof body.field === "string") {
    if (!isIdeaField(body.field)) {
      return NextResponse.json({ error: "Lĩnh vực không hợp lệ" }, { status: 400 })
    }
    data.field = body.field
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ error: "Không có gì để cập nhật" }, { status: 400 })

  // Kiểm tra cuốn sách (nếu có yêu cầu gán) — chỉ chấp nhận sách còn hoạt động
  let targetBookId: string | null = null
  if (typeof body.bookId === "string" && body.bookId) {
    const book = await db.book.findUnique({ where: { id: body.bookId }, select: { id: true, status: true } })
    if (!book || book.status === "archived") {
      return NextResponse.json({ error: "Không tìm thấy cuốn sách (hoặc đã lưu trữ)" }, { status: 400 })
    }
    targetBookId = book.id
  }

  // Chuyển thành đề tài: nếu CHƯA có charter (convertedProjectId null) thì tạo mới
  // ở Cổng 1 rồi gắn; nếu có rồi (vd convert lại sau "Mở lại") giữ nguyên charter cũ.
  if (data.status === "converted") {
    const idea = await db.idea.findUnique({
      where: { id: body.id },
      include: {
        article: { select: { title: true } },
        convertedProject: { select: { code: true } },
      },
    })
    if (!idea) return NextResponse.json({ error: "Không tìm thấy ý tưởng" }, { status: 404 })
    if (idea.convertedProject) {
      // charter đã có — nếu TB kèm bookId thì cập nhật gán sách cho charter cũ luôn
      if (targetBookId) {
        await db.project.update({ where: { id: idea.convertedProjectId! }, data: { bookId: targetBookId, chapterId: null } })
      }
      await db.idea.update({ where: { id: idea.id }, data })
      return NextResponse.json({ ok: true, projectCode: idea.convertedProject.code, reused: true })
    }
    const now = new Date()
    const tags = Array.isArray(idea.tags) ? (idea.tags as string[]) : []
    const domain = ["formal", "life", "social", "applied"].includes(idea.domain) ? idea.domain : "social"
    const originNote = idea.article
      ? `Câu hỏi mở trích từ bài "${idea.article.title.slice(0, 120)}"`
      : idea.origin === "series"
        ? "Ý tưởng từ kế hoạch series"
        : "Ý tưởng TB thêm tay trong module Ý tưởng"
    const project = await db.$transaction(async (tx) => {
      // mã duy nhất: IDEA-YYYY-MM, trùng tháng thì gắn hậu tố -2, -3…
      const mm = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`
      const base = `IDEA-${mm}`
      const clash = await tx.project.findMany({ where: { code: { startsWith: base } }, select: { code: true } })
      const taken = new Set(clash.map((c) => c.code))
      let code = base
      let n = 2
      while (taken.has(code)) code = `${base}-${n++}`
      const created = await tx.project.create({
        data: {
          id: uuidv4(),
          code,
          title: idea.question.slice(0, 300),
          researchQuestions: [{ q: idea.question, type: guessQuestionType(idea.question) }],
          scopeIn:
            idea.context?.trim() ||
            `Trả lời trực tiếp câu hỏi nghiên cứu bằng bằng chứng truy vết được (DOI) từ kho nguồn hiện có.`,
          scopeOut: "Mở rộng chủ đề ngoài câu hỏi nêu trong charter; kiểm chứng thực nghiệm ngoài kho tư liệu hiện có.",
          keywords: tags,
          productType: "quick",
          seedSources: idea.article
            ? [{ title: idea.article.title, doi: null, why: "Bài viết sinh ra ý tưởng này (module Ý tưởng)" }]
            : [],
          milestones: [
            { name: "TB duyệt charter (Cổng 1)", target: "T+0", done: false },
            { name: "Nạp & chấm nguồn", target: "T+1 tuần", done: false },
            { name: "Viết & đóng gói bài quick", target: "T+2 tuần", done: false },
          ],
          llmBudget: 40,
          status: "pending_gate1",
          domain,
          // gán sẵn vào cuốn sách (nút Dự án ở Cổng 1 cho phép đổi/chọn chương sau)
          bookId: targetBookId,
          charterNote: `${originNote}. TB bấm "Đã thành đề tài" ngày ${now.toLocaleDateString("vi-VN")} — charter sinh tự động từ module Ý tưởng, chỉnh trước khi duyệt nếu cần.`,
        },
      })
      await tx.gateDecision.create({
        data: {
          id: uuidv4(),
          gate: 1,
          entityId: created.id,
          decision: "pending",
          note: "Chuyển từ module Ý tưởng — sinh khi TB bấm 'Đã thành đề tài'",
        },
      })
      await tx.idea.update({ where: { id: idea.id }, data: { ...data, convertedProjectId: created.id } })
      return created
    })
    return NextResponse.json({ ok: true, projectId: project.id, projectCode: project.code })
  }

  await db.idea.update({ where: { id: body.id }, data })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const id = new URL(req.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 })
  await db.idea.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
