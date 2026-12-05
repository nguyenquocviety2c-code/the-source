// POST /api/projects/[id]/book — NÚT DỰ ÁN tại Cổng 1 (29/11/2026 · TB chỉ thị):
// gán đề tài vào cuốn sách (+ chương, tuỳ chọn) ngay trên thẻ charter. Bài viết
// của đề tài này khi duyệt Cổng 2 sẽ TỰ ĐỘNG vào chương cần thiết của cuốn sách
// (book-assignment.ts — chọn sẵn ở đây, hoặc agent tự chọn theo nội dung bài).
// body: { bookId: string | null, chapterId: string | null }
//   · bookId null        → bỏ gán (đề tài thường, không thuộc sách nào)
//   · chapterId null     → để agent tự chọn chương khớp chủ đề khi duyệt Cổng 2
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    bookId?: string | null
    chapterId?: string | null
  }
  try {
    const project = await db.project.findUnique({ where: { id } })
    if (!project) return Response.json({ error: "Không tìm thấy đề tài" }, { status: 404 })

    const bookId = body.bookId ?? null
    const chapterId = body.chapterId ?? null

    if (bookId) {
      const book = await db.book.findUnique({ where: { id: bookId } })
      if (!book || book.status === "archived") {
        return Response.json({ error: "Không tìm thấy cuốn sách (hoặc đã lưu trữ)" }, { status: 404 })
      }
    }
    if (chapterId) {
      if (!bookId) return Response.json({ error: "Chọn chương cần chọn sách trước" }, { status: 400 })
      const ch = await db.chapter.findUnique({ where: { id: chapterId } })
      if (!ch || ch.bookId !== bookId) {
        return Response.json({ error: "Chương không thuộc cuốn sách đã chọn" }, { status: 400 })
      }
    }

    await db.project.update({ where: { id }, data: { bookId, chapterId } })
    const book = bookId ? await db.book.findUnique({ where: { id: bookId }, select: { id: true, title: true } }) : null
    const chapter = chapterId ? await db.chapter.findUnique({ where: { id: chapterId }, select: { id: true, title: true } }) : null
    return Response.json({
      ok: true,
      book: book ? { id: book.id, title: book.title } : null,
      chapter: chapter ? { id: chapter.id, title: chapter.title } : null,
    })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
