// App store — tab active + overview dùng chung giữa các màn + trigger chạy pha pipeline
"use client"
import { create } from "zustand"
import type { OverviewResponse } from "@/lib/types"

export type TabId = "dashboard" | "queue" | "library" | "projects" | "schedule" | "settings"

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
      if (res.status === 401) {
        set({ overview: null })
        window.dispatchEvent(new CustomEvent("ts-unauthorized"))
        return false
      }
      const data = (await res.json()) as OverviewResponse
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
