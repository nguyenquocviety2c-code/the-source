// PATCH /api/books/[bookId]/chapters/[chapterId] — sửa tên/mô tả chương hoặc
// dịch chuyển thứ tự (move: up|down). DELETE — xoá chương (bài trong chương
// được gỡ về trạng thái chưa phân chương — Article.chapterId SetNull).
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ bookId: string; chapterId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId, chapterId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    title?: string
    description?: string | null
    move?: "up" | "down"
  }
  try {
    const ch = await db.chapter.findUnique({ where: { id: chapterId } })
    if (!ch || ch.bookId !== bookId) return Response.json({ error: "Không tìm thấy chương" }, { status: 404 })

    // Đổi tên / mô tả
    if (body.title !== undefined || body.description !== undefined) {
      const title = body.title !== undefined ? body.title.trim() : ch.title
      if (!title) return Response.json({ error: "Tên chương không được rỗng" }, { status: 400 })
      const description =
        body.description !== undefined ? (body.description?.trim() || null) : ch.description
      await db.chapter.update({ where: { id: chapterId }, data: { title, description } })
    }

    // Dịch chuyển thứ tự: đổi chỗ với chương kề trên/dưới cùng order
    if (body.move) {
      const delta = body.move === "up" ? -1 : 1
      const siblings = await db.chapter.findMany({ where: { bookId } })
      const sorted = siblings.sort((a, b) => a.order - b.order || a.createdAt.getTime() - b.createdAt.getTime())
      const idx = sorted.findIndex((c) => c.id === chapterId)
      const swapIdx = idx + delta
      if (idx >= 0 && swapIdx >= 0 && swapIdx < sorted.length) {
        const target = sorted[swapIdx]
        // 3 bước tránh va chạm unique/đồng thời: đặt tạm -1 → gán → hoàn tất
        await db.$transaction([
          db.chapter.update({ where: { id: target.id }, data: { order: -1 } }),
          db.chapter.update({ where: { id: ch.id }, data: { order: target.order } }),
          db.chapter.update({ where: { id: target.id }, data: { order: ch.order } }),
        ])
      }
    }
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ bookId: string; chapterId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId, chapterId } = await ctx.params
  try {
    const ch = await db.chapter.findUnique({ where: { id: chapterId } })
    if (!ch || ch.bookId !== bookId) return Response.json({ error: "Không tìm thấy chương" }, { status: 404 })
    await db.chapter.delete({ where: { id: chapterId } }) // Article.chapterId tự SetNull
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
