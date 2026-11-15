// MODULE Ý TƯỞNG — GET /api/ideas (danh sách + bộ đếm) · POST (TB thêm tay)
// · PATCH (đổi trạng thái / sửa) · DELETE (xoá). TB yêu cầu 16/11/2026.
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { uuidv4 } from "@/lib/ids"
import { IDEA_STATUSES, type IdeaStatus } from "@/lib/labels"

export const dynamic = "force-dynamic"

export type IdeaCard = {
  id: string
  question: string
  context: string | null
  domain: string
  status: string
  origin: string
  tags: string[]
  articleId: string | null
  articleTitle: string | null
  projectCode: string | null
  createdAt: string
}

async function listIdeas(): Promise<IdeaCard[]> {
  const ideas = await db.idea.findMany({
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
  const counts: Record<string, number> = { all: ideas.length }
  for (const s of IDEA_STATUSES) counts[s] = 0
  const domains = new Set<string>()
  for (const i of ideas) {
    counts[i.status] = (counts[i.status] ?? 0) + 1
    domains.add(i.domain)
  }
  return NextResponse.json({ ideas, counts, domains: [...domains] })
}

// TB thêm ý tưởng tay
export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => null)) as {
    question?: string
    context?: string
    domain?: string
    tags?: string[]
  } | null
  const question = (body?.question ?? "").trim()
  if (question.length < 15) {
    return NextResponse.json({ error: "Câu hỏi quá ngắn (≥ 15 ký tự)" }, { status: 400 })
  }
  const domain = ["formal", "life", "social", "applied"].includes(body?.domain ?? "") ? body!.domain! : "formal"
  const tags = (body?.tags ?? []).map((t) => String(t).toLowerCase().trim()).filter(Boolean).slice(0, 3)
  const idea = await db.idea.create({
    data: {
      id: uuidv4(),
      question,
      context: (body?.context ?? "").trim() || null,
      domain,
      status: "new",
      origin: "tb",
      tags: tags.length > 0 ? tags : undefined,
    },
  })
  return NextResponse.json({ id: idea.id })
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
  if (Object.keys(data).length === 0) return NextResponse.json({ error: "Không có gì để cập nhật" }, { status: 400 })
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
