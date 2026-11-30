// TRẠNG THÁI JOB DỊCH VI (23/11/2026) — dùng CHUNG bởi:
//   · POST /api/articles/[id]/translate — dịch bản VI, job nền
//   · pipeline AUTO-VI (bài lên Cổng 2 tự mở job dịch)
// 29/11/2026 — CHỈ THỊ TB: BỎ VI-REVIEWER (agent soát bản dịch) — TB trực tiếp
// biên tập bản VI qua vi-edit, tiết kiệm token. Job giờ chỉ DỊCH, không soát.
// Sống trong tiến trình server (đủ dùng: 1 user là TB; restart giữa chừng →
// TB bấm lại là tiếp tục, contentVi cache ở DB bảo toàn).
// 28/11 — AUTO-VI (chỉ thị TB): bài EN lên Cổng 2 (điểm ≥ 8 + đồng thuận
// reviewer) → pipeline tự mở job dịch NGAY, không đợi TB bấm Song ngữ.
// Logic job được tách ra startViTranslationJob() để route translate và
// pipeline dùng CHUNG một mô hình job (không bao giờ chạy 2 job song song
// cho cùng bài nhờ kiểm tra getViJob).
import { db } from "@/lib/db"
import { translateArticle } from "@/lib/agents/writer"

export type ViJobPhase = "translating"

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
  | "started" // vừa mở job nền (dịch)
  | "running" // job nền đang chạy — không mở thêm
  | "cached" // đã có bản dịch (dịch xong là hoàn chỉnh — TB tự biên tập) — không chạy lại
  | "skip" // bài không dịch được (không phải EN / không nội dung)

// Mở job nền dịch cho 1 bài EN. Trả về ngay (không đợi dịch xong —
// dịch chạy sau trong cùng tiến trình server). Idempotent:
//   · đã có bản dịch (contentVi) hoặc bản TB đã chỉnh → cached
//   · job đang chạy → running (không trùng)
// 29/11 — bỏ bước soát (VI-REVIEWER) theo chỉ thị TB: dịch xong là xong,
// TB đọc + trực tiếp biên tập qua "Chỉnh sửa bản dịch" (vi-edit).
export async function startViTranslationJob(articleId: string): Promise<ViJobStart> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd || article.lang !== "en") return "skip"
  if (article.contentVi && article.titleVi) return "cached"
  const cur = getViJob(articleId)
  if (cur?.running) return "running"
  setViJob(articleId, {
    running: true,
    phase: "translating",
    error: null,
    startedAt: Date.now(),
  })
  void (async () => {
    try {
      const art = await db.article.findUnique({ where: { id: articleId } })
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
      setViJob(articleId, { running: false, phase: "translating", error: null, startedAt: Date.now() })
    } catch (e) {
      setViJob(articleId, {
        running: false,
        phase: "translating",
        error: (e as Error).message,
        startedAt: Date.now(),
      })
    }
  })()
  return "started"
}
