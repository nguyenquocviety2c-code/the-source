// TRẠNG THÁI JOB DỊCH + SOÁT VI (23/11/2026) — dùng CHUNG bởi:
//   · POST /api/articles/[id]/translate — dịch (nếu chưa có) rồi TRANSLATION-
//     REVIEWER soát bản VI, cùng 1 job nền
//   · POST /api/articles/[id]/vi-review — TB bấm "Soát lại bản dịch" (force)
// Sống trong tiến trình server (đủ dùng: 1 user là TB; restart giữa chừng →
// TB bấm lại là tiếp tục, contentVi/viReviewedAt cache ở DB bảo toàn).
// 28/11 — AUTO-VI (chỉ thị TB): bài EN lên Cổng 2 (điểm ≥ 8 + đồng thuận
// reviewer) → pipeline tự mở job dịch + soát NGAY, không đợi TB bấm Song ngữ.
// Logic job được tách ra startViTranslationJob() để route translate và
// pipeline dùng CHUNG một mô hình job (không bao giờ chạy 2 job song song
// cho cùng bài nhờ kiểm tra getViJob).
import { db } from "@/lib/db"
import { translateArticle } from "@/lib/agents/writer"
import { reviewViTranslation } from "@/lib/agents/vi-reviewer"

export type ViJobPhase = "translating" | "reviewing"

export type ViJobState = {
  running: boolean
  phase: ViJobPhase
  error: string | null
  startedAt: number
}

const jobs = new Map<string, ViJobState>()

export function getViJob(articleId: string): ViJobState | undefined {
  return jobs.get(articleId)
}

export function setViJob(articleId: string, state: ViJobState): void {
  jobs.set(articleId, state)
}

export function deleteViJob(articleId: string): void {
  jobs.delete(articleId)
}

export type ViJobStart =
  | "started" // vừa mở job nền (dịch → soát)
  | "running" // job nền đang chạy — không mở thêm
  | "cached" // đã có bản dịch hoàn chỉnh (soát xong / TB đã chỉnh) — không chạy lại
  | "skip" // bài không dịch được (không phải EN / không nội dung)

// Mở job nền dịch + soát cho 1 bài EN. Trả về ngay (không đợi dịch xong —
// dịch chạy sau trong cùng tiến trình server). Idempotent:
//   · đã có bản soát xong (viReviewedAt) hoặc bản TB đã chỉnh → cached
//   · job đang chạy → running (không trùng)
//   · chỉ có bản dịch thô (chưa soát) → nhảy thẳng tới bước soát
export async function startViTranslationJob(articleId: string): Promise<ViJobStart> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd || article.lang !== "en") return "skip"
  const tbEdited = !!(article.settings as Record<string, unknown> | null)?.viEditedByTb
  if (article.contentVi && article.titleVi && (article.viReviewedAt || tbEdited)) return "cached"
  const cur = getViJob(articleId)
  if (cur?.running) return "running"
  const hasDraft = !!(article.contentVi && article.titleVi)
  setViJob(articleId, {
    running: true,
    phase: hasDraft ? "reviewing" : "translating",
    error: null,
    startedAt: Date.now(),
  })
  void (async () => {
    try {
      let art = await db.article.findUnique({ where: { id: articleId } })
      if (!art) throw new Error("Bài không còn tồn tại")
      if (!art.contentVi || !art.titleVi) {
        const t = await translateArticle({
          projectId: art.projectId ?? "",
          title: art.title,
          contentMd: art.contentMd!,
          canonicalUrl: null, // bản dịch đọc tại Cổng 2 — KHÔNG gắn canonical Medium
        })
        await db.article.update({
          where: { id: articleId },
          data: { contentVi: t.contentMd, titleVi: t.title, contentViAt: new Date() },
        })
      }
      // TRANSLATION-REVIEWER — soát bản dịch (tự update contentVi nếu có vá)
      setViJob(articleId, { running: true, phase: "reviewing", error: null, startedAt: Date.now() })
      await reviewViTranslation(articleId)
      setViJob(articleId, { running: false, phase: "reviewing", error: null, startedAt: Date.now() })
    } catch (e) {
      // Bản dịch ĐÃ CÓ (chỉ bước soát hỏng) → prefix "review:" để tầng API trả
      // bản chưa soát thay vì chặn TB (đồng bộ với route translate).
      const art = await db.article.findUnique({ where: { id: articleId }, select: { contentVi: true, titleVi: true } })
      const isReviewFailure = !!(art?.contentVi && art?.titleVi)
      setViJob(articleId, {
        running: false,
        phase: "reviewing",
        error: (isReviewFailure ? "review:" : "") + (e as Error).message,
        startedAt: Date.now(),
      })
    }
  })()
  return "started"
}
