"use client"
// DIALOG "NGHIÊN CỨU BỔ SUNG" (BB 29 · UI-ENRICH, nâng cấp BB 33) — bấm nút tại thẻ
// Cổng 2: dialog mở ra Ở CHẾ ĐỘ XÁC NHẬN với 2 nút Hủy / Tiến hành — CHỈ khi TB bấm
// "Tiến hành" mới chính thức gọi agent (hết cảnh mở dialog là tự đốt LLM).
// Agent chạy NỀN (POST → jobId); trạng thái nằm trong store toàn cục
// (src/lib/enrich-monitor.ts) — dialog và pill tiến độ nổi cùng đọc một nguồn,
// pill là bên poll duy nhất. Bấm "Ẩn xuống nền" → đóng dialog, pill vẫn hiện
// tiến độ từng bước; hoàn tất báo rõ, bấm xem mở lại báo cáo này.
import { useEffect, useState } from "react"
import { api, apiPost } from "@/lib/api-client"
import { fmtNumber } from "@/components/app/format"
import { useEnrichMonitor } from "@/lib/enrich-monitor"
import { ENRICH_STEP_META } from "@/lib/enrich-monitor"
import type {
  ArticleCard,
  EnrichAuditDTO,
  EnrichReportDTO,
  EnrichStartResponse,
  EnrichStatusResponse,
  EnrichStepView,
} from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Circle,
  CircleDashed,
  FileImage,
  LoaderCircle,
  Microscope,
  PenLine,
  ShieldCheck,
  TriangleAlert,
  Users,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"

type Phase = "checking" | "confirm" | "starting" | "running" | "done" | "failed"

// ── Vỏ dialog — mở/đóng; nội dung chạy lượt enrich remount theo bài (key) ─────

export function EnrichDialog({
  article,
  onOpenChange,
  onFinished,
}: {
  article: ArticleCard | null
  onOpenChange: (open: boolean) => void
  /** gọi 1 lần khi TB bấm "Đóng & làm mới" sau lượt enrich thành công */
  onFinished: (articleId: string) => void
}) {
  return (
    <Dialog open={article !== null} onOpenChange={(o) => onOpenChange(o)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 leading-snug">
            <Microscope className="size-5 shrink-0 text-primary" aria-hidden />
            Nghiên cứu bổ sung
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-foreground/80">{article?.title}</span>
            <span aria-hidden>·</span>
            <span>
              Agent kiểm tra số từ đúng thiết lập · chiều sâu · tính hấp dẫn · nội dung còn thiếu · ảnh minh hoạ — rồi
              tự chỉnh sửa bài.
            </span>
          </DialogDescription>
        </DialogHeader>
        {article && (
          <EnrichRun
            key={article.articleId}
            article={article}
            onFinished={onFinished}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Nội dung 1 lượt enrich: xác nhận → khởi động → theo dõi → báo cáo ─────────

function EnrichRun({
  article,
  onFinished,
  onClose,
}: {
  article: ArticleCard
  onFinished: (articleId: string) => void
  onClose: () => void
}) {
  // Phase quản lý LUỒNG (confirm/starting…); trạng thái lượt đang theo dõi nằm ở
  // store — dialog chỉ hiển thị, pill là bên poll.
  const [phase, setPhase] = useState<Phase>("checking")
  const [startError, setStartError] = useState<string | null>(null)
  // Lượt cũ ĐÃ KẾT THÚC (không theo dõi trong store) — hiện báo cáo cũ cho TB đọc
  const [oldView, setOldView] = useState<{ steps: EnrichStepView[]; report: EnrichReportDTO | null; error: string | null } | null>(null)

  const track = useEnrichMonitor((s) => s.runs[article.articleId]) ?? null
  const trackRun = useEnrichMonitor((s) => s.track)
  const untrack = useEnrichMonitor((s) => s.untrack)

  // Mount → xác định bối cảnh: có lượt đang chạy (store/máy chủ) → bám ngay;
  // lượt cũ đã kết thúc → hiện báo cáo cũ; CHƯA TỪNG có lượt → chế độ XÁC NHẬN
  // (BB 33: không tự chạy LLM khi TB chỉ mở dialog xem).
  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (useEnrichMonitor.getState().runs[article.articleId]) {
        if (!cancelled) setPhase(useEnrichMonitor.getState().runs[article.articleId].status)
        return
      }
      try {
        const latest = await api<EnrichStatusResponse>(`/api/articles/${article.articleId}/enrich`)
        if (cancelled) return
        if (latest.status === "running") {
          trackRun(article.articleId, article.title, latest.jobId, { auto: true })
          setPhase("running")
          return
        }
        setOldView({ steps: latest.steps, report: latest.report, error: latest.error })
        setPhase(latest.status === "done" ? "done" : "failed")
      } catch {
        // 404 — chưa có lượt nào → chế độ xác nhận, chờ TB bấm "Tiến hành"
        if (!cancelled) setPhase("confirm")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [article.articleId])

  // Bấm "Tiến hành" (hoặc "Thử lại"/"Chạy lại lượt mới") → mới thực sự gọi agent
  const proceed = async () => {
    setStartError(null)
    setPhase("starting")
    try {
      const res = await apiPost<EnrichStartResponse>(`/api/articles/${article.articleId}/enrich`, {})
      // track trước, sau đó mới chuyển phase — đóng dialog giữa chừng pill vẫn bám được
      trackRun(article.articleId, article.title, res.jobId)
      setOldView(null)
      setPhase("running")
    } catch (e) {
      setStartError((e as Error).message)
      setPhase("confirm")
    }
  }

  // Dữ liệu hiển thị: ưu tiên lượt đang theo dõi trong store
  const steps = track?.steps ?? oldView?.steps ?? []
  const report = track?.report ?? oldView?.report ?? null
  const errorMsg = track?.error ?? oldView?.error ?? null
  const runPhase: Phase = track
    ? track.status === "running"
      ? phase === "starting"
        ? "starting"
        : "running"
      : track.status
    : phase

  const byName = new Map(steps.map((s) => [s.name, s]))
  const auditOut = (byName.get("enrich:audit")?.output ?? null) as EnrichAuditDTO | null
  const auditDone = byName.get("enrich:audit")?.status === "done"

  return (
    <div className="space-y-4">
      {/* ── Chế độ xác nhận: Hủy / Tiến hành ── */}
      {phase === "confirm" && (
        <div className="space-y-3">
          <Alert>
            <ClipboardCheck aria-hidden />
            <AlertTitle>Xác nhận tiến hành</AlertTitle>
            <AlertDescription className="space-y-1.5">
              <p>
                Agent ENRICHER sẽ: kiểm tra bài (số từ · chiều sâu · hấp dẫn · nội dung thiếu · ảnh) → thu thập nguồn
                bổ sung từ kho → viết lại giữ trích dẫn cũ → kiểm chứng DOI → hội đồng chấm mù chấm lại. Mất khoảng
                3–10 phút, tốn lệnh LLM theo charter.
              </p>
              <p className="text-muted-foreground">
                Bấm <span className="font-medium text-foreground">Ẩn xuống nền</span> bất cứ lúc nào — thanh tiến độ
                nổi góc màn hình sẽ báo khi hoàn tất.
              </p>
            </AlertDescription>
          </Alert>
          {startError && (
            <Alert variant="destructive">
              <TriangleAlert aria-hidden />
              <AlertTitle>Không khởi động được</AlertTitle>
              <AlertDescription>{startError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={() => void proceed()} className="gap-1.5">
              <Microscope className="size-4" aria-hidden />
              Tiến hành
            </Button>
          </DialogFooter>
        </div>
      )}

      {/* ── Đang khởi động (POST đang bay) ── */}
      {phase === "starting" && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-lg border bg-paper px-3 py-2.5 text-sm" role="status">
            <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
            Đang khởi động agent…
          </div>
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={onClose}>
              Ẩn xuống nền
            </Button>
          </div>
        </div>
      )}

      {(runPhase === "running" || runPhase === "done" || runPhase === "failed") && (
        <>
          {/* ── Trạng thái tổng ── */}
          <div
            className="flex items-center gap-2 rounded-lg border bg-paper px-3 py-2.5 text-sm"
            role="status"
            aria-live="polite"
          >
            {runPhase === "running" && (
              <>
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                Agent đang chạy phía máy chủ — bấm “Ẩn xuống nền”, thanh tiến độ nổi sẽ báo khi xong.
              </>
            )}
            {runPhase === "done" && (
              <>
                <CheckCircle2 className="size-4 shrink-0 text-chart-2" aria-hidden />
                {report?.aborted ? "Đã dừng an toàn" : "Hoàn tất"}
                {report?.edit?.rewritten ? " — bài đã được viết lại, hãy đọc lại toàn bài" : ""}
              </>
            )}
            {runPhase === "failed" && (
              <>
                <TriangleAlert className="size-4 shrink-0 text-chart-4" aria-hidden />
                Lượt chạy thất bại{errorMsg ? `: ${errorMsg}` : ""}
              </>
            )}
          </div>

          {/* ── Stepper: từng bước ── */}
          <ol className="space-y-1.5" aria-label="Tiến độ các bước">
            {ENRICH_STEP_META.map((meta) => {
              const step = byName.get(meta.name)
              const willRun =
                !step &&
                auditDone &&
                auditOut &&
                (meta.name === "enrich:collect" ||
                meta.name === "enrich:rewrite" ||
                meta.name === "enrich:factcheck" ||
                meta.name === "enrich:review"
                  ? auditOut.needsRewrite
                  : meta.name === "enrich:illustrate"
                    ? auditOut.needsIllustration
                    : false)
              const notNeeded = !step && auditDone && !willRun
              return (
                <li
                  key={meta.name}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-sm",
                    step?.status === "running" && "bg-accent",
                    notNeeded && "opacity-55",
                  )}
                >
                  <span className="mt-0.5 shrink-0">
                    {step?.status === "running" ? (
                      <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
                    ) : step?.status === "done" ? (
                      <CheckCircle2 className="size-4 text-chart-2" aria-hidden />
                    ) : step?.status === "failed" ? (
                      <X className="size-4 text-chart-4" aria-hidden />
                    ) : willRun ? (
                      <CircleDashed className="size-4 text-muted-foreground" aria-hidden />
                    ) : (
                      <Circle className="size-4 text-muted-foreground/40" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <meta.icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      <span className={cn(step?.status === "running" && "font-medium")}>{meta.label}</span>
                      {step?.status === "failed" && (
                        <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                          lỗi
                        </Badge>
                      )}
                      {notNeeded && <span className="text-xs text-muted-foreground">(không cần)</span>}
                    </span>
                    {step?.status === "failed" && step.error && (
                      <p className="mt-0.5 text-xs text-chart-4">{step.error}</p>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>

          {/* ── Kết quả kiểm tra (hiện ngay khi audit xong, các bước sau vẫn chạy) ── */}
          {auditOut && <AuditSection audit={auditOut} />}

          {/* ── Báo cáo tổng khi xong ── */}
          {runPhase === "done" && report && <ReportSection report={report} />}

          {/* ── Nút đáy dialog ── */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {runPhase === "failed" && (
              <Button variant="outline" size="sm" onClick={() => void proceed()} className="gap-1.5">
                <LoaderCircle className="size-4" aria-hidden />
                Thử lại
              </Button>
            )}
            {runPhase === "done" && (
              <>
                {!track && (
                  <Button variant="outline" size="sm" onClick={onClose} className="gap-1.5">
                    Hủy
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => void proceed()} className="gap-1.5">
                  <Microscope className="size-4" aria-hidden />
                  Tiến hành lượt mới
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (track) untrack(article.articleId) // đã xem — hạ pill
                    onFinished(article.articleId)
                    onClose()
                  }}
                  className="gap-1.5"
                >
                  <Check className="size-4" aria-hidden />
                  Đóng &amp; làm mới thẻ bài
                </Button>
              </>
            )}
            {runPhase === "running" && (
              <Button variant="outline" size="sm" onClick={onClose}>
                Ẩn xuống nền — agent chạy tiếp
              </Button>
            )}
            {runPhase === "failed" && (
              <Button variant="outline" size="sm" onClick={onClose}>
                Hủy
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ── Kết quả kiểm tra 5 tiêu chí (audit) ──────────────────────────────────────

function ScoreBadge({ score }: { score: number | null }) {
  if (score == null)
    return (
      <Badge variant="outline" className="bg-paper text-muted-foreground">
        chưa chấm
      </Badge>
    )
  return (
    <Badge
      className={cn(
        "tabular-nums",
        score >= 7.5 ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "border-chart-4/40 bg-chart-4/10 text-chart-4",
      )}
    >
      {score.toFixed(1)}/10
    </Badge>
  )
}

function AuditSection({ audit }: { audit: EnrichAuditDTO }) {
  const lengthOk = audit.lengthVerdict === "ok"
  return (
    <section className="space-y-2 rounded-lg border p-3" aria-label="Kết quả kiểm tra bài">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <ClipboardCheck className="size-3.5" aria-hidden />
        Kết quả kiểm tra
      </h3>
      <ul className="space-y-1.5 text-sm">
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-28 shrink-0 text-muted-foreground">Số từ vs thiết lập:</span>
          <span className="tabular-nums">
            {fmtNumber(audit.wordCount)} từ · khung {fmtNumber(audit.frameMin)}–{fmtNumber(audit.frameMax)}
          </span>
          <Badge
            className={
              lengthOk ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "border-chart-4/40 bg-chart-4/10 text-chart-4"
            }
          >
            {lengthOk ? "ĐẠT" : audit.lengthVerdict === "short" ? "NGẮN" : "DÀI"}
          </Badge>
        </li>
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-28 shrink-0 text-muted-foreground">Chiều sâu phân tích:</span>
          <ScoreBadge score={audit.depthScore} />
        </li>
        {audit.depthIssues.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-8 text-xs text-muted-foreground sm:pl-30">
            {audit.depthIssues.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        )}
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-28 shrink-0 text-muted-foreground">Tính hấp dẫn:</span>
          <ScoreBadge score={audit.engagementScore} />
        </li>
        {audit.engagementIssues.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-8 text-xs text-muted-foreground sm:pl-30">
            {audit.engagementIssues.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        )}
        <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="min-w-28 shrink-0 text-muted-foreground">Nội dung cần bổ sung:</span>
          {audit.missingContent.length > 0 ? (
            <ul className="min-w-0 flex-1 list-disc space-y-0.5 pl-4 text-sm sm:pl-8">
              {audit.missingContent.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          ) : (
            <span className="text-chart-2">không — đủ nội dung quan trọng</span>
          )}
        </li>
        <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-28 shrink-0 text-muted-foreground">Ảnh minh hoạ:</span>
          <span className="tabular-nums">
            {audit.imageCount}/{audit.imageQuota} ảnh · {audit.citationCount} trích dẫn
          </span>
          {audit.imageCount === 0 && (
            <Badge className="border-chart-4/40 bg-chart-4/10 text-chart-4">chưa có ảnh</Badge>
          )}
        </li>
      </ul>
      {audit.summary && (
        <p className="rounded-lg bg-accent/50 p-2.5 text-sm italic text-foreground/80">{audit.summary}</p>
      )}
    </section>
  )
}

// ── Báo cáo tổng (kế hoạch + đã sửa + kiểm chứng + hội đồng) ─────────────────

function ReportSection({ report }: { report: EnrichReportDTO }) {
  const { edit, illustration, factcheck, review } = report
  return (
    <section className="space-y-3" aria-label="Báo cáo nghiên cứu bổ sung">
      {report.aborted && (
        <Alert>
          <TriangleAlert aria-hidden />
          <AlertTitle>Đã dừng an toàn</AlertTitle>
          <AlertDescription>{report.aborted}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border p-3">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Kế hoạch đã thực hiện</h4>
        <ul className="mt-1.5 space-y-1 text-sm">
          {report.plan.map((p, i) => (
            <li key={i} className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-chart-2" aria-hidden />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>

      {edit && !edit.aborted && edit.rewritten && (
        <div className="rounded-lg border border-chart-2/40 bg-chart-2/5 p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-chart-2">Đã chỉnh sửa bài</h4>
          <ul className="mt-1.5 space-y-1 text-sm">
            <li className="flex flex-wrap items-center gap-x-2">
              Số từ:{" "}
              <span className="font-medium tabular-nums">
                {fmtNumber(edit.wordBefore)} → {fmtNumber(edit.wordAfter)}
              </span>
              <Badge
                className={
                  edit.lengthVerdict === "ok"
                    ? "border-chart-2/40 bg-chart-2/10 text-chart-2"
                    : "border-chart-4/40 bg-chart-4/10 text-chart-4"
                }
              >
                {edit.lengthVerdict === "ok" ? "đúng khung" : edit.lengthVerdict === "short" ? "vẫn ngắn" : "vẫn dài"}
              </Badge>
            </li>
            <li>
              Trích dẫn: <span className="font-medium">{edit.claimsMapped}</span> claim khớp nguồn
              {(edit.droppedCitations ?? 0) > 0 && (
                <>
                  {" "}
                  · <span className="font-medium text-chart-4">loại {edit.droppedCitations} trích dẫn chết/sai</span>
                </>
              )}
              {edit.claimsSalvaged && (
                <>
                  {" "}
                  · <span className="text-muted-foreground">đối chiếu dựng lại cơ khí từ marker [n] (GLM quên khối JSON)</span>
                </>
              )}
              {edit.newCitations > 0 && (
                <>
                  {" "}
                  · <span className="font-medium text-chart-2">+{edit.newCitations} trích dẫn mới</span> từ{" "}
                  {edit.sourcesFetched} nguồn bổ sung
                </>
              )}
            </li>
            {edit.sectionsAdded.length > 0 && (
              <li className="flex flex-wrap items-baseline gap-1">
                Section mới:
                {edit.sectionsAdded.map((s) => (
                  <Badge key={s} variant="outline" className="bg-paper text-xs font-normal">
                    {s}
                  </Badge>
                ))}
              </li>
            )}
            {edit.titleChanged && (
              <li className="text-muted-foreground">Tiêu đề đã được siết lại (slug/đường dẫn giữ nguyên).</li>
            )}
          </ul>
        </div>
      )}

      {illustration && (
        <div className="rounded-lg border p-3 text-sm">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ảnh minh hoạ</h4>
          <p className="mt-1.5">
            Nhúng <span className="font-medium tabular-nums">{illustration.embedded}</span>/
            {illustration.planned || illustration.embedded} ảnh
            {illustration.dropped > 0 && (
              <span className="text-muted-foreground"> · bỏ {illustration.dropped} ảnh hỏng QA</span>
            )}
            {illustration.skipped && <span className="text-muted-foreground"> · {illustration.skipped}</span>}
          </p>
        </div>
      )}

      {factcheck && (
        <div className="rounded-lg border p-3 text-sm">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Kiểm chứng trích dẫn (cơ khí)
          </h4>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge
              className={
                factcheck.failed === 0
                  ? "border-chart-2/40 bg-chart-2/10 text-chart-2"
                  : "border-chart-4/40 bg-chart-4/10 text-chart-4"
              }
            >
              {factcheck.failed === 0 ? "SẠCH" : `${factcheck.failed} lỗi`}
            </Badge>
            {factcheck.warned > 0 && (
              <span className="text-muted-foreground">
                {factcheck.warned} cảnh báo (DOI không kiểm được / đối chiếu yếu)
              </span>
            )}
          </p>
        </div>
      )}

      {review && (
        <div className="rounded-lg border p-3 text-sm">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Hội đồng chấm mù chấm lại
          </h4>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge
              className={
                review.pass ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "border-chart-4/40 bg-chart-4/10 text-chart-4"
              }
            >
              {review.avg.toFixed(2)}/10 {review.pass ? "ĐẠT" : "KHÔNG đạt"}
            </Badge>
            <span className="text-muted-foreground">
              {review.passCount}/{review.total} reviewer đạt · điểm cũ đã thay bằng điểm bản mới
            </span>
          </p>
        </div>
      )}

      {report.warnings.length > 0 && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          <AlertTitle>Lưu ý</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {report.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {!report.aborted && (edit?.rewritten || illustration?.embedded) && (
        <p className="rounded-lg bg-accent/50 p-2.5 text-sm">
          Bài đã được cập nhật — hãy bấm <span className="font-medium">Đọc toàn bài</span> để đọc lại bản mới trước
          khi phán quyết Cổng 2.
        </p>
      )}
    </section>
  )
}
