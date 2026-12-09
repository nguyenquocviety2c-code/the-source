// API BẢN THẢO BIÊN TẬP SÁCH (09/12/2026 · TB chỉ thị) — nút "Biên tập" trong
// module Dự án dùng các endpoint này:
//   GET    /api/books/[bookId]/manuscript            → cấu trúc mục lục + thống kê (không tải nội dung)
//   GET    /api/books/[bookId]/manuscript?key=<key>  → nội dung đầy đủ một mục (bản đè hoặc gốc VI/EN)
//   PUT    /api/books/[bookId]/manuscript {key, contentMd} → lưu bản biên tập của mục
//   DELETE /api/books/[bookId]/manuscript?key=<key>  → bỏ bản đè, phục hồi nội dung gốc
// key: preface | conclusion | references | appendix | lead:<chapterId> | article:<articleId>
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import {
  deleteManuscriptSection,
  isValidSectionKey,
  manuscriptOutline,
  manuscriptSectionContent,
  saveManuscriptSection,
} from "@/lib/book-manuscript"
import type { ManuscriptSaveResponse, ManuscriptSectionContent, ManuscriptResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const key = req.nextUrl.searchParams.get("key")
  try {
    if (key) {
      if (!isValidSectionKey(key)) {
        return Response.json({ error: "Khóa mục bản thảo không hợp lệ" }, { status: 400 })
      }
      const content = await manuscriptSectionContent(bookId, key)
      if (!content) return Response.json({ error: "Không tìm thấy mục của cuốn sách này" }, { status: 404 })
      return Response.json(content satisfies ManuscriptSectionContent)
    }
    const outline = await manuscriptOutline(bookId)
    if (!outline) return Response.json({ error: "Không tìm thấy cuốn sách" }, { status: 404 })
    return Response.json(outline satisfies ManuscriptResponse)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { key?: string; contentMd?: string }
  const key = body.key ?? ""
  const contentMd = body.contentMd ?? ""
  if (!isValidSectionKey(key)) {
    return Response.json({ error: "Khóa mục bản thảo không hợp lệ" }, { status: 400 })
  }
  try {
    // sách phải tồn tại trước khi lưu
    const book = await db.book.findUnique({ where: { id: bookId }, select: { id: true } })
    if (!book) return Response.json({ error: "Không tìm thấy cuốn sách" }, { status: 404 })
    const saved = await saveManuscriptSection(bookId, key, contentMd)
    if ("error" in saved) return Response.json({ error: saved.error }, { status: 400 })
    const payload: ManuscriptSaveResponse = { ok: true, key, ...saved }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const key = req.nextUrl.searchParams.get("key") ?? ""
  if (!isValidSectionKey(key)) {
    return Response.json({ error: "Khóa mục bản thảo không hợp lệ" }, { status: 400 })
  }
  try {
    const result = await deleteManuscriptSection(bookId, key)
    if ("error" in result) return Response.json({ error: result.error }, { status: 400 })
    return Response.json({ ok: true, key, restored: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
