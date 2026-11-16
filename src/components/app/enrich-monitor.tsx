"use client"
// ENRICH BACKGROUND MONITOR (BB 33 · UI-ENRICH) — thanh tiến độ NGỒI NỔI cho lượt
// "Nghiên cứu bổ sung" chạy nền. Bấm "Ẩn xuống nền" → pill này vẫn hiện: bài nào
// đang chạy, bước mấy trên 6, đang làm gì — xong báo "Hoàn tất", bấm vào mở lại
// báo cáo. Sống qua đổi tab; F5 tự bám lại (GET /api/enrich/running).
import { useEffect } from "react"
import {
  pollEnrichRun,
  reattachRunningEnriches,
  enrichProgress,
  useEnrichMonitor,
} from "@/lib/enrich-monitor"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { CheckCircle2, ChevronUp, LoaderCircle, Microscope, TriangleAlert, X } from "lucide-react"
import { cn } from "@/lib/utils"

export function EnrichBackgroundMonitor({ onOpenQueue }: { onOpenQueue: () => void }) {
  const runs = useEnrichMonitor((s) => s.runs)
  const requestOpen = useEnrichMonitor((s) => s.requestOpen)
  const untrack = useEnrichMonitor((s) => s.untrack)

  // Mount → bám lại lượt đang chạy phía máy chủ (F5 không mất dấu)
  useEffect(() => {
    void reattachRunningEnriches()
  }, [])

  // Poll MỌI lượt running mỗi 3s — nguồn poll duy nhất của app (dialog chỉ đọc store)
  useEffect(() => {
    const running = Object.values(runs).filter((r) => r.status === "running")
    if (running.length === 0) return
    const ids = running.map((r) => ({ articleId: r.articleId, jobId: r.jobId }))
    const t = setInterval(() => {
      for (const r of ids) void pollEnrichRun(r.articleId, r.jobId)
    }, 3000)
    return () => clearInterval(t)
  }, [runs])

  const list = Object.values(runs)
  if (list.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed right-3 bottom-14 z-50 flex w-[calc(100%-1.5rem)] max-w-sm flex-col-reverse gap-2 sm:right-5 sm:bottom-16"
      role="region"
      aria-label="Tiến độ nghiên cứu bổ sung chạy nền"
    >
      {list.map((r) => {
        const prog = enrichProgress(r.steps)
        return (
          <div
            key={r.articleId}
            className={cn(
              "pointer-events-auto rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur",
              r.status === "running" && "border-primary/40",
              r.status === "done" && "border-chart-2/50",
              r.status === "failed" && "border-chart-4/60",
            )}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0" aria-hidden>
                {r.status === "running" ? (
                  <LoaderCircle className="size-4 animate-spin text-primary" />
                ) : r.status === "done" ? (
                  <CheckCircle2 className="size-4 text-chart-2" />
                ) : (
                  <TriangleAlert className="size-4 text-chart-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold leading-snug">
                  <Microscope className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  Nghiên cứu bổ sung
                  <span className="font-normal text-muted-foreground">— {r.status === "running" ? "đang chạy nền" : r.status === "done" ? "hoàn tất" : "lỗi"}</span>
                </p>
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground" title={r.title}>
                  {r.title}
                </p>
                {r.status === "running" && (
                  <>
                    <p className="mt-1.5 text-xs">
                      <span className="font-medium tabular-nums">
                        Bước {Math.min(prog.doneCount + 1, prog.total)}/{prog.total}
                      </span>
                      {" · "}
                      {prog.currentLabel ?? "đang khởi động…"}
                    </p>
                    <Progress value={prog.percent} className="mt-1.5 h-1.5" aria-label={`Tiến độ ${prog.percent}%`} />
                  </>
                )}
                {r.status === "done" && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.report?.edit?.rewritten
                      ? "Bài đã được viết lại — bấm xem báo cáo."
                      : r.report?.aborted
                        ? `Dừng an toàn: ${r.report.aborted.slice(0, 80)}`
                        : "Không cần chỉnh sửa — bấm xem báo cáo."}
                  </p>
                )}
                {r.status === "failed" && (
                  <p className="mt-1 line-clamp-2 text-xs text-chart-4">{r.error ?? "Lượt chạy thất bại"}</p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-center gap-1">
                {r.status === "running" ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label="Mở dialog tiến độ chi tiết"
                    title="Xem chi tiết trong dialog"
                    onClick={() => {
                      onOpenQueue()
                      requestOpen(r.articleId)
                    }}
                  >
                    <ChevronUp className="size-4" aria-hidden />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => {
                      onOpenQueue()
                      requestOpen(r.articleId)
                    }}
                  >
                    Xem
                  </Button>
                )}
                {r.status !== "running" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground"
                    aria-label="Ẩn thông báo này"
                    onClick={() => untrack(r.articleId)}
                  >
                    <X className="size-3.5" aria-hidden />
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
