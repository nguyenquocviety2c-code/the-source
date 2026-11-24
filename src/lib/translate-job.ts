// TRẠNG THÁI JOB DỊCH + SOÁT VI (23/11/2026) — dùng CHUNG bởi:
//   · POST /api/articles/[id]/translate — dịch (nếu chưa có) rồi TRANSLATION-
//     REVIEWER soát bản VI, cùng 1 job nền
//   · POST /api/articles/[id]/vi-review — TB bấm "Soát lại bản dịch" (force)
// Sống trong tiến trình server (đủ dùng: 1 user là TB; restart giữa chừng →
// TB bấm lại là tiếp tục, contentVi/viReviewedAt cache ở DB bảo toàn).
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
