// Gán / bỏ gán / dịch chuyển bài trong chương sách (29/11/2026 · TB chỉ thị):
//  · POST  {articleId}          — gán bài EN gốc vào chương (chuyển chương nếu
//                                 bài đã nằm chương khác — chapterId chỉ giữ 1 giá trị)
//  · DELETE ?articleId=          — gỡ bài khỏi chương (trở lại trạng thái chưa phân chương)
//  · PATCH {articleId, move}     — dịch bài lên/xuống trong chương (chapterOrder)
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest, ctx: { params: Promise<{ bookId: string; chapterId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId, chapterId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { articleId?: string }
  if (!body.articleId) return Response.json({ error: "Thiếu articleId" }, { status: 400 })
  try {
    const ch = await db.chapter.findUnique({ where: { id: chapterId } })
    if (!ch || ch.bookId !== bookId) return Response.json({ error: "Không tìm thấy chương" }, { status: 404 })
    const a = await db.article.findUnique({ where: { id: body.articleId } })
    if (!a) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
    if (a.parentArticleId) return Response.json({ error: "Chỉ gán bài gốc EN — bản dịch mở qua trình đọc" }, { status: 400 })
    if (a.status === "rejected") return Response.json({ error: "Bài bị từ chối không gán vào sách" }, { status: 400 })
    // xếp cuối chương: chapterOrder = max hiện có + 1
    const arts = await db.article.findMany({ where: { chapterId }, select: { chapterOrder: true } })
    const nextOrder = arts.reduce((m, x) => Math.max(m, x.chapterOrder ?? -1), -1) + 1
    await db.article.update({
      where: { id: a.id },
      data: { chapterId, chapterOrder: nextOrder },
    })
    return Response.json({ ok: true, chapterOrder: nextOrder })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ bookId: string; chapterId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId, chapterId } = await ctx.params
  const articleId = new URL(req.url).searchParams.get("articleId")
  if (!articleId) return Response.json({ error: "Thiếu articleId" }, { status: 400 })
  try {
    const ch = await db.chapter.findUnique({ where: { id: chapterId } })
    if (!ch || ch.bookId !== bookId) return Response.json({ error: "Không tìm thấy chương" }, { status: 404 })
    const a = await db.article.findUnique({ where: { id: articleId } })
    if (!a || a.chapterId !== chapterId) return Response.json({ error: "Bài không thuộc chương này" }, { status: 400 })
    await db.article.update({ where: { id: articleId }, data: { chapterId: null, chapterOrder: null } })
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ bookId: string; chapterId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId, chapterId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { articleId?: string; move?: "up" | "down" }
  if (!body.articleId || !body.move) return Response.json({ error: "Thiếu articleId/move" }, { status: 400 })
  try {
    const ch = await db.chapter.findUnique({ where: { id: chapterId } })
    if (!ch || ch.bookId !== bookId) return Response.json({ error: "Không tìm thấy chương" }, { status: 404 })
    const arts = await db.article.findMany({ where: { chapterId } })
    const sorted = arts.sort(
      (x, y) => (x.chapterOrder ?? 999) - (y.chapterOrder ?? 999) || x.createdAt.getTime() - y.createdAt.getTime(),
    )
    const idx = sorted.findIndex((x) => x.id === body.articleId)
    const swapIdx = idx + (body.move === "up" ? -1 : 1)
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return Response.json({ ok: true })
    // chuẩn hoá 0..n-1 rồi đổi chỗ 2 phần tử kề nhau
    const ids = sorted.map((x) => x.id)
    ;[ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]]
    await db.$transaction(
      ids.map((id, order) => db.article.update({ where: { id }, data: { chapterOrder: order } })),
    )
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
