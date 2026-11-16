"use client"
// THANH TIẾN ĐỘ "NGHIÊN CỨU BỔ SUNG" CHẠY NỀN (BB 33 · UI-ENRICH-PROGRESS)
// Mount 1 lần trong shell app (ngay trên footer) → hiện tiến độ mọi lượt enrich
// đang chạy, kể cả khi TB đã "Ẩn xuống nền" dialog hoặc đang ở màn khác.
//   · Bootstrap: GET /api/enrich lúc tải app — tải lại trang vẫn bám được lượt
//     đang chạy phía máy chủ.
//   · Poll từng bài 3s (bỏ qua bài đang mở dialog — dialog tự poll).
//   · Hoàn tất / thất bại → toast + bắn sự kiện cho QueueScreen làm mới thẻ;
//     hàng chuyển thành "Xem báo cáo" cho tới khi TB đóng.
import { useEffect, useRef, useState } from "react"
import { api } from "@/lib/api-client"
import { useAppStore } from "@/lib/store"
import { useToast } from "@/hooks/use-toast"
import { enrichProgress } from "@/components/app/enrich-steps"
import type { EnrichRunningResponse, EnrichStatusResponse, EnrichStepView } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { ToastAction } from "@/components/ui/toast"
import { CheckCircle2, ChevronRight, LoaderCircle, Microscope, TriangleAlert, X } from "lucide-react"
import { cn } from "@/lib/utils"

type Row = {
  articleId: string
  title: string
  status: "running" | "done" | "failed"
  steps: EnrichStepView[]
  error: string | null
}

export function EnrichTrackerBar() {
  const jobs = useAppStore((s) => s.enrichJobs)
  const dialogFor = useAppStore((s) => s.enrichDialogFor)
  const { toast } = useToast()
  const [rows, setRows] = useState<Record<string, Row>>({})

  // Bám các job trong store → đảm bảo mỗi job có 1 hàng hiển thị
  useEffect(() => {
    setRows((prev) => {
      let changed = false
      const next = { ...prev }
      for (const [id, j] of Object.entries(jobs)) {
        if (next[id]?.status === "running") {
          if (next[id].title !== j.title) next[id] = { ...next[id], title: j.title }
          else continue
        } else if (!next[id]) {
          next[id] = { articleId: id, title: j.title, status: "running", steps: [], error: null }
        } else {
          continue
        }
        changed = true
      }
      return changed ? next : prev
    })
  }, [jobs])

  // Bootstrap: tải lại trang → hỏi máy chủ lượt nào đang chạy (chưa biết nhờ store)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await api<EnrichRunningResponse>("/api/enrich")
        if (cancelled) return
        const s = useAppStore.getState()
        for (const j of res.jobs) {
          if (!s.enrichJobs[j.articleId]) s.trackEnrichJob(j.articleId, { jobId: j.jobId, title: j.title })
        }
      } catch {
        // chưa đăng nhập / lỗi mạng — bỏ qua, lượt sau poll không có gì để bám
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Poll mỗi 3s các lượt đang chạy (trừ bài đang mở dialog — dialog tự poll).
  // useAppStore.getState() trong interval để luôn đọc state mới, tránh stale closure.
  // inFlight chống chồng request: phản hồi chậm hơn 3s → vòng sau chưa được hỏi lại.
  const inFlight = useRef<Set<string>>(new Set())
  useEffect(() => {
    const timer = setInterval(() => {
      const s = useAppStore.getState()
      const ids = Object.keys(s.enrichJobs).filter((id) => s.enrichDialogFor !== id && !inFlight.current.has(id))
      for (const id of ids) inFlight.current.add(id)
      void Promise.all(
        ids.map(async (id) => {
          const job = s.enrichJobs[id]
          try {
            const res = await api<EnrichStatusResponse>(`/api/articles/${id}/enrich?jobId=${job.jobId}`)
            const st = useAppStore.getState() // untrack có thể đã chạy ở request song song
            if (!(id in st.enrichJobs)) return
            const finished = res.status === "done" || res.status === "failed"
            setRows((prev) => ({
              ...prev,
              [id]: {
                articleId: id,
                title: job.title,
                status: finished ? res.status : "running",
                steps: res.steps,
                error: res.error,
              },
            }))
            if (finished) {
              st.untrackEnrichJob(id)
              st.fireEnrichFinished(id, job.title)
              if (res.status === "done") {
                toast({
                  title: "Nghiên cứu bổ sung hoàn tất",
                  description: job.title,
                  action: (
                    <ToastAction altText="Xem báo cáo" onClick={() => openDialog(id)}>
                      Xem báo cáo
                    </ToastAction>
                  ),
                })
              } else {
                toast({
                  title: "Lượt nghiên cứu bổ sung thất bại",
                  description: res.error ?? job.title,
                  variant: "destructive",
                  action: (
                    <ToastAction altText="Xem chi tiết" onClick={() => openDialog(id)}>
                      Xem chi tiết
                    </ToastAction>
                  ),
                })
              }
            }
          } catch {
            // lỗi mạng nhất thời — vòng sau thử lại
          } finally {
            inFlight.current.delete(id)
          }
        }),
      )
    }, 3000)
    return () => clearInterval(timer)
  }, [])

  // Mở lại dialog enrich (từ toast / hàng tiến độ): sang màn Hàng chờ → tab Cổng 2
  function openDialog(articleId: string) {
    const s = useAppStore.getState()
    s.setTab("queue")
    s.requestOpenEnrich(articleId)
    setRows((prev) => {
      if (!(articleId in prev)) return prev
      const next = { ...prev }
      delete next[articleId] // đã mở dialog — hàng "Xem báo cáo" hết cần
      return next
    })
  }

  function dismissRow(articleId: string) {
    setRows((prev) => {
      if (!(articleId in prev)) return prev
      const next = { ...prev }
      delete next[articleId]
      return next
    })
  }

  const list = Object.values(rows).filter((r) => !(r.status === "running" && dialogFor === r.articleId))
  if (list.length === 0) return null

  return (
    <div
      className="glass border-t px-4 md:px-6 py-2"
      role="status"
      aria-live="polite"
      aria-label="Tiến độ nghiên cứu bổ sung chạy nền"
    >
      <div className="mx-auto w-full max-w-6xl space-y-2">
        {list.map((r) => (
          <EnrichRow key={r.articleId} row={r} onOpen={openDialog} onDismiss={dismissRow} />
        ))}
      </div>
    </div>
  )
}

// ── 1 hàng tiến độ: tiêu đề · thanh % · bước đang chạy · nút mở/đóng ─────────

function EnrichRow({ row, onOpen, onDismiss }: { row: Row; onOpen: (id: string) => void; onDismiss: (id: string) => void }) {
  const p = enrichProgress(row.steps)
  const running = row.status === "running"
  return (
    <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
      <div className="min-w-0 space-y-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {running ? (
            <LoaderCircle className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden />
          ) : row.status === "done" ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-chart-2" aria-hidden />
          ) : (
            <TriangleAlert className="size-3.5 shrink-0 text-chart-4" aria-hidden />
          )}
          <span className="truncate text-xs font-medium">{row.title}</span>
          <span
            className={cn(
              "shrink-0 text-[10px] font-medium",
              running ? "text-muted-foreground" : row.status === "done" ? "text-chart-2" : "text-chart-4",
            )}
          >
            · Nghiên cứu bổ sung {running ? "đang chạy" : row.status === "done" ? "— hoàn tất" : "— thất bại"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Progress
            value={running ? p.percent : row.status === "done" ? 100 : p.percent}
            className={cn(
              "h-1.5 flex-1",
              row.status === "done" && "bg-chart-2/20 [&_[data-slot=progress-indicator]]:bg-chart-2",
              row.status === "failed" && "bg-chart-4/20 [&_[data-slot=progress-indicator]]:bg-chart-4",
            )}
            aria-label={`Tiến độ ${p.done}/${p.total} bước`}
          />
          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground" aria-hidden>
            {running ? `${p.done}/${p.total}` : row.status === "done" ? `${p.total}/${p.total}` : `${p.done}/${p.total}`}
          </span>
        </div>
        <p className="truncate text-[10px] text-muted-foreground">
          {running
            ? p.runningLabel
              ? `Bước ${Math.min(p.done + 1, p.total)}/${p.total} — ${p.runningLabel}`
              : p.done > 0
                ? "Đang chuyển bước…"
                : "Đang khởi động agent…"
            : row.status === "failed" && row.error
              ? `Lỗi: ${row.error}`
              : "Bấm Xem báo cáo để đọc kết quả trước khi phán quyết Cổng 2."}
        </p>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={() => onOpen(row.articleId)}
        >
          <Microscope className="size-3.5" aria-hidden />
          {running ? "Mở" : "Xem báo cáo"}
          <ChevronRight className="size-3" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={running ? "Ẩn hàng tiến độ này" : "Đóng hàng kết quả này"}
          onClick={() => onDismiss(row.articleId)}
        >
          <X className="size-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  )
}
