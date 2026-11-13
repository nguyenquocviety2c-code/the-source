"use client"
// DIALOG "NGHIÊN CỨU BỔ SUNG" (BB 29 · UI-ENRICH) — bấm nút tại thẻ Cổng 2:
// agent ENRICHER chạy NỀN (POST /api/articles/[id]/enrich → jobId) — dialog poll
// GET mỗi 3s hiển thị từng bước + báo cáo tổng khi xong. Đóng dialog KHÔNG làm
// dừng agent (chạy phía máy chủ); mở lại → bám đúng lượt đang chạy.
// Sau khi xong: đọc lại toàn bài (bài đã được sửa) rồi TB mới phán quyết.
import { useEffect, useState } from "react"
import { api, apiPost } from "@/lib/api-client"
import { fmtNumber } from "@/components/app/format"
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Circle,
  CircleDashed,
  Database,
  FileImage,
  LoaderCircle,
  Microscope,
  PenLine,
  ShieldCheck,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

// Thứ tự + nhãn các bước (đối chiếu enricher.ts — name step machine)
const STEP_META: { name: string; label: string; icon: LucideIcon }[] = [
  { name: "enrich:audit", label: "Kiểm tra bài — số từ · chiều sâu · hấp dẫn · ảnh", icon: ClipboardCheck },
  { name: "enrich:collect", label: "Thu thập nguồn bổ sung từ kho", icon: Database },
  { name: "enrich:rewrite", label: "Viết lại bài theo kế hoạch", icon: PenLine },
  { name: "enrich:illustrate", label: "Sinh ảnh minh hoạ", icon: FileImage },
  { name: "enrich:factcheck", label: "Kiểm chứng trích dẫn (cơ khí)", icon: ShieldCheck },
  { name: "enrich:review", label: "Hội đồng chấm mù chấm lại", icon: Users },
]

type Phase = "starting" | "running" | "done" | "failed"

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

// ── Nội dung 1 lượt enrich: khởi động job → poll → báo cáo ───────────────────

function EnrichRun({
  article,
  onFinished,
  onClose,
}: {
  article: ArticleCard
  onFinished: (articleId: string) => void
  onClose: () => void
}) {
  const [phase, setPhase] = useState<Phase>("starting")
  const [jobId, setJobId] = useState<string | null>(null)
  const [steps, setSteps] = useState<EnrichStepView[]>([])
  const [report, setReport] = useState<EnrichReportDTO | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [runNonce, setRunNonce] = useState(0) // >0 = TB chủ ý chạy LƯỢT MỚI (không bám lượt cũ)

  // Mount → bám lượt gần nhất: chưa có / đang chạy → khởi động (POST idempotent);
  // lượt cũ ĐÃ KẾT THÚC → hiện luôn báo cáo cũ, chờ TB bấm "Chạy lại lượt mới" —
  // tránh đốt LLM không chủ ý khi TB chỉ định mở lại xem kết quả.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const start = async () => {
        try {
          const res = await apiPost<EnrichStartResponse>(`/api/articles/${article.articleId}/enrich`, {})
          if (cancelled) return
          setJobId(res.jobId)
          setPhase("running")
        } catch (e) {
          if (!cancelled) {
            setErrorMsg((e as Error).message)
            setPhase("failed")
          }
        }
      }
      if (runNonce > 0) {
        setPhase("starting")
        setSteps([])
        setReport(null)
        setErrorMsg(null)
        await start()
        return
      }
      let latest: EnrichStatusResponse | null = null
      try {
        latest = await api<EnrichStatusResponse>(`/api/articles/${article.articleId}/enrich`)
      } catch {
        latest = null // 404 — chưa có lượt nào
      }
      if (cancelled) return
      if (!latest || latest.status === "running") {
        await start() // chưa có lượt → tạo; đang chạy → bám (POST idempotent)
        return
      }
      // lượt cũ đã kết thúc → hiện báo cáo lượt đó, TB tự quyết chạy lại
      setSteps(latest.steps)
      setReport(latest.report)
      setJobId(latest.jobId)
      if (latest.status === "done") setPhase("done")
      else {
        setErrorMsg(latest.error ?? "Lượt nghiên cứu bổ sung gần nhất thất bại")
        setPhase("failed")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [article.articleId, runNonce])

  // Có jobId + đang chạy → poll tiến độ mỗi 3s
  useEffect(() => {
    if (phase !== "running" || !jobId) return
    let stop = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const poll = async () => {
      try {
        const res = await api<EnrichStatusResponse>(`/api/articles/${article.articleId}/enrich?jobId=${jobId}`)
        if (stop) return
        setSteps(res.steps)
        setReport(res.report)
        if (res.status === "done") {
          setPhase("done")
          return
        }
        if (res.status === "failed") {
          setErrorMsg(res.error ?? "Lượt nghiên cứu bổ sung thất bại")
          setPhase("failed")
          return
        }
      } catch {
        // lỗi mạng nhất thời — poll lại sau
      }
      if (!stop) timer = setTimeout(poll, 3000)
    }
    void poll()
    return () => {
      stop = true
      if (timer) clearTimeout(timer)
    }
  }, [article.articleId, jobId, phase])

  // Bước đã có trong job / sẽ chạy (suy từ audit) / không cần
  const byName = new Map(steps.map((s) => [s.name, s]))
  const auditOut = (byName.get("enrich:audit")?.output ?? null) as EnrichAuditDTO | null
  const auditDone = byName.get("enrich:audit")?.status === "done"

  return (
    <div className="space-y-4">
      {/* ── Trạng thái tổng ── */}
      <div
        className="flex items-center gap-2 rounded-lg border bg-paper px-3 py-2.5 text-sm"
        role="status"
        aria-live="polite"
      >
        {phase === "starting" && (
          <>
            <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
            Đang khởi động agent…
          </>
        )}
        {phase === "running" && (
          <>
            <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
            Agent đang chạy phía máy chủ — đóng dialog vẫn chạy tiếp, mở lại để xem tiếp.
          </>
        )}
        {phase === "done" && (
          <>
            <CheckCircle2 className="size-4 shrink-0 text-chart-2" aria-hidden />
            {report?.aborted ? "Đã dừng an toàn" : "Hoàn tất"}
            {report?.edit?.rewritten ? " — bài đã được viết lại, hãy đọc lại toàn bài" : ""}
          </>
        )}
        {phase === "failed" && (
          <>
            <TriangleAlert className="size-4 shrink-0 text-chart-4" aria-hidden />
            Lượt chạy thất bại{errorMsg ? `: ${errorMsg}` : ""}
          </>
        )}
      </div>

      {/* ── Stepper: từng bước ── */}
      <ol className="space-y-1.5" aria-label="Tiến độ các bước">
        {STEP_META.map((meta) => {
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
      {phase === "done" && report && <ReportSection report={report} />}

      {/* ── Nút đáy dialog ── */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {phase === "failed" && (
          <Button variant="outline" size="sm" onClick={() => setRunNonce((n) => n + 1)} className="gap-1.5">
            <LoaderCircle className="size-4" aria-hidden />
            Thử lại
          </Button>
        )}
        {phase === "done" && (
          <>
            <Button variant="outline" size="sm" onClick={() => setRunNonce((n) => n + 1)} className="gap-1.5">
              <Microscope className="size-4" aria-hidden />
              Chạy lại lượt mới
            </Button>
            <Button
              size="sm"
              onClick={() => {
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
        {(phase === "starting" || phase === "running" || phase === "failed") && (
          <Button variant="outline" size="sm" onClick={onClose}>
            {phase === "running" ? "Ẩn xuống nền — agent chạy tiếp" : "Đóng"}
          </Button>
        )}
      </div>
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
