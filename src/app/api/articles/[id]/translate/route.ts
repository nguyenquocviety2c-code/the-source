// POST /api/articles/[id]/translate — BB 27: bản dịch VN để TB đọc song ngữ khi duyệt.
// TB bấm nút "Song ngữ" trong dialog Đọc toàn bài → API dịch (dùng TRANSLATOR agent)
// và CACHE vào cột contentVi/titleVi; bài bị sửa lại (updatedAt mới hơn) → tự dịch lại.
// Pha PUBLISH tái dùng cache này cho bài con VI đăng Blogger — không gọi LLM 2 lần.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { translateArticle } from "@/lib/agents/writer"

export const dynamic = "force-dynamic"

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  try {
    const article = await db.article.findUnique({ where: { id } })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
    if (!article.contentMd) return Response.json({ error: "Bài chưa có nội dung" }, { status: 400 })
    if (article.lang !== "en") return Response.json({ error: "Chỉ dịch bài gốc tiếng Anh" }, { status: 400 })

    // Bản dịch chỉ hết hiệu lực khi contentMd đổi — và mọi luồng đổi contentMd
    // (revision-rewrite) đều xoá contentVi → cứ CÓ là còn tươi (status bump không ảnh hưởng).
    const fresh = !!(article.contentVi && article.titleVi)
    if (fresh) {
      return Response.json({ ok: true, cached: true, title: article.titleVi, contentMd: article.contentVi })
    }

    const t = await translateArticle({
      projectId: article.projectId ?? "",
      title: article.title,
      contentMd: article.contentMd,
      canonicalUrl: null, // preview duyệt — KHÔNG gắn canonical Medium vào bản preview
    })
    await db.article.update({
      where: { id },
      data: { contentVi: t.contentMd, titleVi: t.title, contentViAt: new Date() },
    })
    return Response.json({ ok: true, cached: false, title: t.title, contentMd: t.contentMd })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
