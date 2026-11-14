"use client"
// ENRICH MONITOR (BB 33 · UI-ENRICH) — theo dõi nghiên cứu bổ sung chạy nền TOÀN CỤC.
// Vấn đề cũ: bấm "Ẩn xuống nền" xong là mất dấu — TB phải nhớ mở lại từng bài mới
// biết lượt enrich chạy đến đâu. Giờ: mọi lượt enrich đang chạy được theo dõi trong
// store này; <EnrichBackgroundMonitor/> (mount ở page) poll mỗi 3s và hiển thị
// thanh tiến độ nổi góc màn hình — sống sót qua mọi lần đổi tab; F5 tự bám lại
// (GET /api/enrich/running). Dialog enrich đọc trạng thái từ store (một nguồn
// dữ liệu — hết cảnh dialog và pill cùng poll một job).
import { create } from "zustand"
import { api } from "@/lib/api-client"
import type { LucideIcon } from "lucide-react"
import { ClipboardCheck, Database, FileImage, PenLine, ShieldCheck, Users } from "lucide-react"
import type { EnrichReportDTO, EnrichStatusResponse, EnrichStepView } from "@/lib/types"

// Thứ tự + nhãn các bước (đối chiếu enricher.ts — name step machine) — dùng chung
// cho dialog enrich lẫn pill tiến độ chạy nền.
export const ENRICH_STEP_META: { name: string; label: string; icon: LucideIcon }[] = [
  { name: "enrich:audit", label: "Kiểm tra bài — số từ · chiều sâu · hấp dẫn · ảnh", icon: ClipboardCheck },
  { name: "enrich:collect", label: "Thu thập nguồn bổ sung từ kho", icon: Database },
  { name: "enrich:rewrite", label: "Viết lại bài theo kế hoạch", icon: PenLine },
  { name: "enrich:illustrate", label: "Sinh ảnh minh hoạ", icon: FileImage },
  { name: "enrich:factcheck", label: "Kiểm chứng trích dẫn (cơ khí)", icon: ShieldCheck },
  { name: "enrich:review", label: "Hội đồng chấm mù chấm lại", icon: Users },
]

/** Bước đang chạy + tiến độ hoàn thành (x/6 + %) — suy từ danh sách step của job */
export function enrichProgress(steps: EnrichStepView[]): {
  currentLabel: string | null
  doneCount: number
  total: number
  percent: number
} {
  const total = ENRICH_STEP_META.length
  let doneCount = 0
  let currentName: string | null = null
  for (const meta of ENRICH_STEP_META) {
    const st = steps.find((s) => s.name === meta.name)?.status
    if (st === "done") doneCount++
    else if ((st === "running" || st === "pending" || st === undefined) && !currentName) {
      // bước đầu tiên chưa xong = bước "đang chờ tới lượt"
      currentName = meta.name
      break
    }
  }
  // bước đang chạy thật sự (status running) ưu tiên hiển thị
  const runningName = steps.find((s) => s.status === "running")?.name
  const label =
    ENRICH_STEP_META.find((m) => m.name === (runningName ?? currentName))?.label ?? null
  return { currentLabel: label, doneCount, total, percent: Math.round((doneCount / total) * 100) }
}

export type EnrichTrackStatus = "running" | "done" | "failed"

export type EnrichTrack = {
  articleId: string
  title: string
  jobId: string
  status: EnrichTrackStatus
  steps: EnrichStepView[]
  report: EnrichReportDTO | null
  error: string | null
  /** biết lượt này do TB bấm nút (có pill) hay do reload tự bám lại */
  auto: boolean
  startedAt: number
}

type EnrichMonitorState = {
  runs: Record<string, EnrichTrack>
  /** pill bấm "xem" → xin mở lại dialog tại queue-screen (nonce để mở lại chính bài đã mở) */
  openRequest: { articleId: string; nonce: number } | null
  track: (articleId: string, title: string, jobId: string, opts?: { auto?: boolean }) => void
  applyStatus: (articleId: string, res: EnrichStatusResponse) => void
  markFailed: (articleId: string, message: string) => void
  untrack: (articleId: string) => void
  requestOpen: (articleId: string) => void
  clearOpenRequest: () => void
}

export const useEnrichMonitor = create<EnrichMonitorState>((set) => ({
  runs: {},
  openRequest: null,
  track: (articleId, title, jobId, opts) =>
    set((s) => ({
      runs: {
        ...s.runs,
        [articleId]: {
          articleId,
          title,
          jobId,
          status: "running",
          steps: [],
          report: null,
          error: null,
          auto: opts?.auto ?? false,
          startedAt: Date.now(),
        },
      },
    })),
  applyStatus: (articleId, res) =>
    set((s) => {
      const cur = s.runs[articleId]
      if (!cur) return s
      return {
        runs: {
          ...s.runs,
          [articleId]: {
            ...cur,
            status: res.status === "done" ? "done" : res.status === "failed" ? "failed" : "running",
            steps: res.steps,
            report: res.report,
            error: res.error ?? null,
          },
        },
      }
    }),
  markFailed: (articleId, message) =>
    set((s) => {
      const cur = s.runs[articleId]
      if (!cur) return s
      return { runs: { ...s.runs, [articleId]: { ...cur, status: "failed", error: message } } }
    }),
  untrack: (articleId) =>
    set((s) => {
      const next = { ...s.runs }
      delete next[articleId]
      return { runs: next }
    }),
  requestOpen: (articleId) => set({ openRequest: { articleId, nonce: Date.now() } }),
  clearOpenRequest: () => set({ openRequest: null }),
}))

// ── Poll một lượt đang chạy (gọi từ EnrichBackgroundMonitor — nguồn poll duy nhất) ──
export async function pollEnrichRun(articleId: string, jobId: string): Promise<void> {
  const { applyStatus, markFailed } = useEnrichMonitor.getState()
  try {
    const res = await api<EnrichStatusResponse>(`/api/articles/${articleId}/enrich?jobId=${jobId}`)
    applyStatus(articleId, res)
  } catch (e) {
    // lỗi mạng nhất thời — giữ running, vòng sau poll lại; chỉ fail khi rõ ràng
    const msg = (e as Error).message
    if (/HTTP 404|HTTP 400/.test(msg)) markFailed(articleId, msg)
  }
}

// ── F5/đổi thiết bị: bám lại các lượt enrich đang chạy phía máy chủ ──
export type RunningEnrichInfo = { articleId: string; title: string; jobId: string }

export async function reattachRunningEnriches(): Promise<void> {
  try {
    const list = await api<RunningEnrichInfo[]>("/api/enrich/running")
    const { track, runs } = useEnrichMonitor.getState()
    for (const r of list) {
      if (!runs[r.articleId]) track(r.articleId, r.title, r.jobId, { auto: true })
    }
  } catch {
    // endpoint lỗi → bỏ qua (pill sẽ không hiện sau reload, dialog vẫn bám được)
  }
}
