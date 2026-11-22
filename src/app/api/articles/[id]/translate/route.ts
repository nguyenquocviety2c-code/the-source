// POST /api/articles/[id]/translate — BB 27: bản dịch VN để TB đọc song ngữ khi duyệt.
// TB bấm nút "Song ngữ" trong dialog Đọc toàn bài → API dịch (dùng TRANSLATOR agent)
// và CACHE vào cột contentVi/titleVi; bài bị sửa lại (updatedAt mới hơn) → tự dịch lại.
// Pha PUBLISH tái dùng cache này cho bài con VI đăng Blogger — không gọi LLM 2 lần.
//
// FIX 502 17/11/2026 — MÔ HÌNH JOB NỀN: trước đây API giữ request mở suốt 60–74s
// (dịch tuần tự 12–13 chunk) → gateway preview cắt tại ~60s, browser nhận
// "Lỗi HTTP 502 — phản hồi không hợp lệ" dù backend vẫn chạy xong. Giờ API:
//   · có cache      → trả ngay (cached: true)
//   · đang dịch     → trả "in_progress" (không mở kết nối dài)
//   · chưa có       → BẮT ĐẦU job nền, trả "started"
// Frontend POLL lại mỗi 5s — job xong ghi cache → lượt poll kế trả bài dịch.
// (Không dùng pool song song: đo trực tiếp 17/11 — z.ai 429 chặn call đồng thời
// kéo dài, chỉ chịu được nhịp tuần tự; llm() tự retry 429 backoff 20/40/60s.)
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { translateArticle } from "@/lib/agents/writer"
import { sanitizeArticleMd } from "@/lib/article-sanitize"

export const dynamic = "force-dynamic"

// Trạng thái job nền theo articleId — sống trong tiến trình server (đủ dùng:
// 1 user là TB; server restart giữa chừng → TB bấm lại là dịch tiếp, cache bảo toàn)
const inflight = new Map<string, { running: boolean; error: string | null; startedAt: number }>()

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
    if (article.contentVi && article.titleVi) {
      // SANITIZE khi trả cache (chỉ thị TB 17/11): bản cache dịch TRƯỚC ngày bỏ
      // caption/disclosure vẫn sạch khi TB đọc — không cần dịch lại.
      // FIX 23/11: lột thêm fence wrapper (đồng bộ gates/publish) cho đồng nhất.
      const clean = sanitizeArticleMd(article.contentVi).contentMd
      return Response.json({ ok: true, cached: true, status: "done", title: article.titleVi, contentMd: clean })
    }

    // Job nền đang chạy cho bài này → báo tiến độ, KHÔNG mở call dài
    const cur = inflight.get(id)
    if (cur?.running) {
      return Response.json({ ok: true, cached: false, status: "in_progress" })
    }
    // Job vừa DỞCH (server giữ state) → trả lỗi của lượt đó cho TB thấy lý do;
    // xoá entry sau khi trả — lượt POST kế (TB bấm "Thử lại") dịch lại từ đầu.
    if (cur && !cur.running && cur.error) {
      inflight.delete(id)
      return Response.json({ ok: false, cached: false, status: "error", error: cur.error }, { status: 500 })
    }

    // BẮT ĐẦU job nền — response trả NGAY, dịch chạy sau
    inflight.set(id, { running: true, error: null, startedAt: Date.now() })
    void (async () => {
      try {
        const t = await translateArticle({
          projectId: article.projectId ?? "",
          title: article.title,
          contentMd: article.contentMd!,
          canonicalUrl: null, // preview duyệt — KHÔNG gắn canonical Medium vào bản preview
        })
        await db.article.update({
          where: { id },
          data: { contentVi: t.contentMd, titleVi: t.title, contentViAt: new Date() },
        })
        inflight.set(id, { running: false, error: null, startedAt: Date.now() })
      } catch (e) {
        inflight.set(id, { running: false, error: (e as Error).message, startedAt: Date.now() })
      }
    })()
    return Response.json({ ok: true, cached: false, status: "started" })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
