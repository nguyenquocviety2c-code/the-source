import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { sanitizeArticleMd } from "@/lib/article-sanitize"
import { getViJob, deleteViJob, startViTranslationJob } from "@/lib/translate-job"
import type { ViReviewReport } from "@/lib/agents/vi-reviewer"

export const dynamic = "force-dynamic"

// POST /api/articles/[id]/translate — mô hình JOB NỀN + POLL (fix 502 17/11):
// response trả NGAY, dịch chạy sau. 23/11 — nâng cấp chuỗi job thành
// TRANSLATE → VI-REVIEW (agent TRANSLATION-REVIEWER soát bản dịch ngay khi
// dịch xong — TB luôn đọc bản ĐÃ SOÁT ở Cổng 2, không cần thao tác thêm):
//   · Chưa có bản dịch → dịch → soát → done
//   · Có bản dịch nhưng CHƯA từng soát (viReviewedAt null — bài cũ/server
//     restart giữa chừng) → chỉ chạy soát → done
//   · Đã soát → trả cache kèm báo cáo viReview
// Lỗi SOÁT không chặn TB đọc bản dịch: trả về bản chưa soát + reviewError
// (viReviewedAt còn null → lượt TB bấm lại sẽ tự soát tiếp).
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
    // 24/11 — BẢN VI DO TB BIÊN TẬP (vi-edit): trả cache NGAY, KHÔNG sanitize lại
    // (văn bản TB đã lưu là bản chính — TB thấy lại đúng kí tự mình đã lưu), KHÔNG
    // soi lại tự động (nhánh viReviewedAt dưới không áp — viReviewedAt đã xoá khi lưu).
    if (article.contentVi && article.titleVi && (article.settings as Record<string, unknown> | null)?.viEditedByTb) {
      return Response.json({
        ok: true,
        cached: true,
        status: "done",
        title: article.titleVi,
        contentMd: article.contentVi,
        review: null,
        tbEdited: true,
      })
    }
    if (article.contentVi && article.titleVi && article.viReviewedAt) {
      // SANITIZE khi trả cache (chỉ thị TB 17/11): bản cache dịch TRƯỚC ngày bỏ
      // caption/disclosure vẫn sạch khi TB đọc — không cần dịch lại.
      // FIX 23/11: lột thêm fence wrapper (đồng bộ gates/publish) cho đồng nhất.
      const clean = sanitizeArticleMd(article.contentVi).contentMd
      const report = (article.viReview ?? null) as ViReviewReport | null
      return Response.json({
        ok: true,
        cached: true,
        status: "done",
        title: article.titleVi,
        contentMd: clean,
        review: report,
      })
    }

    // Job nền đang chạy cho bài này → báo tiến độ, KHÔNG mở call dài
    const cur = getViJob(id)
    if (cur?.running) {
      return Response.json({ ok: true, cached: false, status: "in_progress", phase: cur.phase })
    }
    // Job vừa DỞ (server giữ state) → trả lỗi của lượt đó cho TB thấy lý do;
    // xoá entry sau khi trả — lượt POST kế (TB bấm "Thử lại") dịch lại từ đầu.
    if (cur && !cur.running && cur.error) {
      deleteViJob(id)
      // Lỗi SOÁT (bản dịch đã có, chỉ soát hỏng) → KHÔNG chặn TB: trả bản
      // chưa soát kèm cảnh báo để TB vẫn đọc được, lượt sau tự soát lại.
      if (cur.error.startsWith("review:") && article.contentVi && article.titleVi) {
        const clean = sanitizeArticleMd(article.contentVi).contentMd
        return Response.json({
          ok: true,
          cached: false,
          status: "done",
          title: article.titleVi,
          contentMd: clean,
          review: null,
          reviewError: cur.error.slice("review:".length),
        })
      }
      return Response.json({ ok: false, cached: false, status: "error", error: cur.error }, { status: 500 })
    }

    // BẮT ĐẦU job nền — response trả NGAY, dịch + soát chạy sau.
    // 28/11 — tách logic job thành startViTranslationJob() dùng CHUNG với
    // pipeline (AUTO-VI: bài đạt ≥ 8 lên Cổng 2 tự mở cùng job này) — mô
    // hình job không đổi: 1 job/bài, idempotent qua getViJob.
    const started = await startViTranslationJob(id)
    if (started === "cached") {
      // hiếm — hết hiệu lực giữa check đầu route và đây (điều kiện giống hệt
      // nhánh cache phía trên; trả lại nhánh cache cho an toàn)
      const clean = sanitizeArticleMd(article.contentVi!).contentMd
      return Response.json({ ok: true, cached: true, status: "done", title: article.titleVi, contentMd: clean, review: null })
    }
    return Response.json({ ok: true, cached: false, status: "started" })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
