import { NextRequest } from "next/server"
import { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

// POST /api/articles/[id]/vi-edit — TB TỰ BIÊN TẬP bản dịch VI tại Cổng 2 (24/11):
// TB sửa trực tiếp bản VI trong dialog Song ngữ (Đọc toàn bài) → lưu xuống
// contentVi/titleVi. Bản đã LƯU trở thành BẢN CHÍNH:
//   · Pha PUBLISH thấy contentVi có sẵn → tái dùng đúng bản này làm bài VI đăng
//     Blogger (không dịch lại — cacheFresh trong phasePublish).
//   · Cờ settings.viEditedByTb=true chặn mọi lượt DỊCH LẠI / SOÁT TỰ ĐỘNG về sau
//     (translate + vi-review đều kiểm tra) — văn bản TB đã duyệt không bị ai vá đè.
//   · Báo cáo viReview cũ bị xoá (văn bản đã đổi — báo cáo cũ không còn đúng).
// Chỉ áp cho bài gốc EN đang chờ Cổng 2; phán quyết approve vẫn đi qua /api/gates
// như thường — pha đăng tự lấy đúng bản TB đã lưu.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { title?: string; contentMd?: string }
  try {
    const article = await db.article.findUnique({ where: { id } })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
    if (article.lang !== "en") {
      return Response.json({ error: "Chỉ biên tập bản dịch của bài gốc tiếng Anh" }, { status: 400 })
    }
    const title = (body.title ?? "").trim()
    const contentMd = (body.contentMd ?? "").trim()
    if (title.length < 4) {
      return Response.json({ error: "Tiêu đề bản tiếng Việt quá ngắn (≥ 4 ký tự)" }, { status: 400 })
    }
    if (contentMd.length < 50) {
      return Response.json({ error: "Nội dung bản tiếng Việt trống hoặc quá ngắn (≥ 50 ký tự)" }, { status: 400 })
    }

    const now = new Date()
    const prev = (article.settings as Record<string, unknown> | null) ?? {}
    await db.article.update({
      where: { id },
      data: {
        contentVi: contentMd,
        titleVi: title,
        contentViAt: now,
        // Báo cáo soát cũ hết hiệu lực — văn bản đã đổi tay TB; bản mới là bản CHÍNH
        // (DbNull: sentinel chuẩn Prisma khi xoá cột Json — null trần lỗi type InputJsonValue)
        viReview: Prisma.DbNull,
        viReviewedAt: null,
        // Cờ "TB đã tự biên tập" (không đụng schema — settings là JSON free-form,
        // effectiveWriterSettings chỉ đọc lengthMin/lengthMax/questions/angles/notes
        // nên khoá thừa vô hại với mọi luồng Writer/cài đặt hiện có)
        settings: { ...prev, viEditedByTb: true, viEditedAt: now.toISOString() },
      },
    })
    return Response.json({ ok: true, title, contentMd, tbEdited: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
