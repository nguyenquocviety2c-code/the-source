// App store — tab active + overview dùng chung giữa các màn + trigger chạy pha pipeline
"use client"
import { create } from "zustand"
import type { OverviewResponse } from "@/lib/types"

export type TabId = "dashboard" | "queue" | "library" | "projects" | "schedule" | "agents" | "settings"

/** Type guard: payload phải đủ các nhóm chính của overview thì mới cho vào store */
function isOverviewResponse(data: unknown): data is OverviewResponse {
  if (!data || typeof data !== "object") return false
  const d = data as Record<string, unknown>
  return (
    typeof d.today === "string" &&
    !!d.gates && typeof d.gates === "object" &&
    !!d.pipeline && typeof d.pipeline === "object" &&
    !!d.sources && typeof d.sources === "object" &&
    !!d.graph && typeof d.graph === "object" &&
    !!d.articles && typeof d.articles === "object" &&
    !!d.metrics && typeof d.metrics === "object" &&
    !!d.llm && typeof d.llm === "object"
  )
}

type AppState = {
  tab: TabId
  setTab: (t: TabId) => void
  overview: OverviewResponse | null
  overviewLoading: boolean
  refreshOverview: () => Promise<boolean>
  phaseToast: string | null // thông báo khi chạy pha pipeline
}

export const useAppStore = create<AppState>((set) => ({
  tab: "dashboard",
  setTab: (t) => set({ tab: t }),
  overview: null,
  overviewLoading: false,
  refreshOverview: async () => {
    set({ overviewLoading: true })
    try {
      const res = await fetch("/api/overview", { cache: "no-store" })
      if (!res.ok) return false
      const data = (await res.json()) as OverviewResponse
      // chống crash: payload lỗi (vd {error}) thiếu cấu trúc overview → bỏ qua,
      // giữ overview cũ/null thay vì set object thiếu field làm Home văng màn trắng
      if (!isOverviewResponse(data)) return false
      set({ overview: data })
      return true
    } catch {
      // giữ nguyên data cũ khi lỗi mạng nhẹ
      return false
    } finally {
      set({ overviewLoading: false })
    }
  },
  phaseToast: null,
}))
