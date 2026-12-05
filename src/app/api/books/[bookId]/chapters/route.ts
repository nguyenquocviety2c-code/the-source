// POST /api/books/[bookId]/chapters — TB tạo chương chủ đề mới cho sách
// (29/11/2026 · TB chỉ thị): sách chia thành các chương chủ đề, bài phù hợp
// chương nào được gán thẳng vào chương đó. Chương mới xếp cuối sách.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { title?: string; description?: string }
  const title = (body.title ?? "").trim()
  if (!title) return Response.json({ error: "Thiếu tên chương" }, { status: 400 })
  try {
    const book = await db.book.findUnique({ where: { id: bookId } })
    if (!book) return Response.json({ error: "Không tìm thấy sách" }, { status: 404 })
    const max = await db.chapter.aggregate({ where: { bookId }, _max: { order: true } })
    const ch = await db.chapter.create({
      data: {
        bookId,
        title,
        description: (body.description ?? "").trim() || null,
        order: (max._max.order ?? -1) + 1,
      },
    })
    return Response.json({ id: ch.id, title: ch.title, order: ch.order })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
