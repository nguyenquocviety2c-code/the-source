import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { reviewViTranslation } from "@/lib/agents/vi-reviewer"
import { getViJob, setViJob, deleteViJob } from "@/lib/translate-job"
import type { ViReviewReport } from "@/lib/agents/vi-reviewer"

export const dynamic = "force-dynamic"

// POST /api/articles/[id]/vi-review — TB bấm "Soát lại bản dịch" tại Cổng 2:
// TRANSLATION-REVIEWER chạy lại trên bản VI hiện có (force — kể cả đã soát).
// Mô hình job nền + poll giống translate: response trả NGAY.
// Lưu ý: chỉ soát được khi đã CÓ bản dịch (contentVi) — chưa có thì TB bấm
// Song ngữ để dịch trước, dịch xong sẽ tự soát.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  try {
    const article = await db.article.findUnique({ where: { id } })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
    if (!article.contentVi || !article.titleVi) {
      return Response.json({ error: "Bài chưa có bản dịch — bấm Song ngữ để dịch trước" }, { status: 400 })
    }

    // 24/11 — BẢN VI DO TB BIÊN TẬP: bản CHÍNH, không soi tự động lại —
    // reviewer "tự vá" sẽ ghi đè văn bản TB đã tự sửa/duyệt. Muốn chỉnh nữa
    // thì TB bấm "Chỉnh sửa bản dịch" (vi-edit) tại dialog Song ngữ.
    if ((article.settings as Record<string, unknown> | null)?.viEditedByTb) {
      return Response.json({ error: "Bản dịch VI đã do TB tự biên tập — đây là bản chính, không soát tự động lại" }, { status: 400 })
    }

    // Job (dịch hoặc soát) đang chạy → báo tiến độ
    const cur = getViJob(id)
    if (cur?.running) {
      return Response.json({ ok: true, status: "in_progress", phase: cur.phase })
    }
    if (cur && !cur.running && cur.error) deleteViJob(id) // reset lỗi lượt trước

    // Bản đã soát và TB chỉ đang poll → trả thẳng báo cáo (idempotent)
    if (article.viReviewedAt) {
      const report = (article.viReview ?? null) as ViReviewReport | null
      return Response.json({ ok: true, status: "done", review: report })
    }

    setViJob(id, { running: true, phase: "reviewing", error: null, startedAt: Date.now() })
    void (async () => {
      try {
        await reviewViTranslation(id)
        setViJob(id, { running: false, phase: "reviewing", error: null, startedAt: Date.now() })
      } catch (e) {
        setViJob(id, { running: false, phase: "reviewing", error: (e as Error).message, startedAt: Date.now() })
      }
    })()
    return Response.json({ ok: true, status: "started" })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
