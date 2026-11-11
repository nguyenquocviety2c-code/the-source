"use client"
// MÀN: Hàng chờ duyệt ⭐ (BB 9.2) — 3 cổng của Tổng biên tập:
// Cổng 1 charter đề tài (thẻ charter 6 trường) · Cổng 2 bài viết (điểm rubric từng reviewer + đối chiếu claim→DOI)
// · Cổng 3 sách (Phase 2). Hành động: Duyệt / Yêu cầu sửa / Từ chối — mọi phán quyết ghi vào sổ cổng.
import { useCallback, useEffect, useState } from "react"
import { api, apiPost } from "@/lib/api-client"
import { useAppStore } from "@/lib/store"
import { useToast } from "@/hooks/use-toast"
import { DomainBadge, LangBadge, ScoreBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtNumber, relTime } from "@/components/app/format"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardCheck,
  ExternalLink,
  Info,
  LoaderCircle,
  SquarePen,
  Newspaper,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { ArticleCard, CharterCard, ClaimCard, GatesResponse, ReviewCard } from "@/lib/types"

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu + hằng số
// ─────────────────────────────────────────────────────────────────────────────

type Decision = "approve" | "reject" | "request_changes"
type DecisionTarget = { gate: 1 | 2; entityId: string; label: string }
type GateDecisionResult = { ok: boolean; decisionId: string; effects: string[] }

// Rubric 7 tiêu chí (BB 14.2) — key khớp scores trong ReviewCard
const RUBRIC: { key: string; short: string; weight: number }[] = [
  { key: "c1", short: "Trích dẫn & đối chiếu", weight: 3 },
  { key: "c2", short: "Nguồn tươi & không rút hồi", weight: 1 },
  { key: "c3", short: "Độ sâu & giá trị thực nghiệm", weight: 2 },
  { key: "c4", short: "Cấu trúc, mạch lạc", weight: 1 },
  { key: "c5", short: "Đúng chuẩn nền tảng đích", weight: 1 },
  { key: "c6", short: "Không trùng bài cũ", weight: 1 },
  { key: "c7", short: "Disclosure AI + độ dài", weight: 1 },
]

const REVIEWER_LABELS: Record<string, string> = {
  R1: "R1 — Sự thực & trích dẫn",
  R2: "R2 — Chuyên gia khối",
  R3: "R3 — Giáo dung & nền tảng",
}

const QTYPE_TONE: Record<string, string> = {
  "mô tả": "border-muted-foreground/30",
  "nhân quả": "border-muted-foreground/30",
  "dự báo": "border-muted-foreground/30",
}

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null
}

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "")
}

// ─────────────────────────────────────────────────────────────────────────────
// MÀN CHÍNH
// ─────────────────────────────────────────────────────────────────────────────

export function QueueScreen() {
  const { overview, refreshOverview } = useAppStore()
  const { toast } = useToast()
  const [gates, setGates] = useState<GatesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("gate1")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<Decision | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Dialog "Yêu cầu sửa" (ghi chú bắt buộc) + AlertDialog "Từ chối" (ghi chú tuỳ chọn)
  const [changesTarget, setChangesTarget] = useState<DecisionTarget | null>(null)
  const [changesNote, setChangesNote] = useState("")
  const [changesError, setChangesError] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<DecisionTarget | null>(null)
  const [rejectNote, setRejectNote] = useState("")

  const loadGates = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<GatesResponse>("/api/gates")
      setGates(data)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Fetch khi mount + sau mỗi lần đổi tab cổng (giữ data cũ, không nhấp nháy skeleton)
  useEffect(() => {
    void loadGates()
  }, [loadGates, activeTab])

  async function decide(target: DecisionTarget, decision: Decision, note?: string): Promise<boolean> {
    setBusyId(target.entityId)
    setBusyAction(decision)
    setSubmitting(true)
    try {
      const body: { gate: 1 | 2; entityId: string; decision: Decision; note?: string } = {
        gate: target.gate,
        entityId: target.entityId,
        decision,
      }
      if (note && note.trim()) body.note = note.trim()
      const res = await apiPost<GateDecisionResult>("/api/gates", body)
      toast({
        title: "Đã ghi phán quyết",
        description: res.effects.length > 0 ? res.effects.join("; ") : `Cổng ${target.gate} — ${decision} đã ghi vào sổ cổng.`,
      })
      // Xoá thẻ khỏi list cục bộ, rồi refetch gates + overview (badge sidebar) cho chắc
      setGates((prev) =>
        prev
          ? {
              ...prev,
              gate1: target.gate === 1 ? prev.gate1.filter((c) => c.projectId !== target.entityId) : prev.gate1,
              gate2: target.gate === 2 ? prev.gate2.filter((a) => a.articleId !== target.entityId) : prev.gate2,
            }
          : prev,
      )
      void loadGates()
      void refreshOverview()
      return true
    } catch (e) {
      toast({
        title: "Không ghi được phán quyết",
        description: (e as Error).message,
        variant: "destructive",
      })
      return false
    } finally {
      setBusyId(null)
      setBusyAction(null)
      setSubmitting(false)
    }
  }

  function openChanges(t: DecisionTarget) {
    setChangesNote("")
    setChangesError(null)
    setChangesTarget(t)
  }

  function closeChanges() {
    setChangesTarget(null)
    setChangesNote("")
    setChangesError(null)
  }

  async function submitChanges() {
    if (!changesTarget) return
    if (!changesNote.trim()) {
      setChangesError("Cần ghi chú để pipeline/Scout hiểu điều cần sửa.")
      return
    }
    const ok = await decide(changesTarget, "request_changes", changesNote)
    if (ok) closeChanges()
  }

  function openReject(t: DecisionTarget) {
    setRejectNote("")
    setRejectTarget(t)
  }

  function closeReject() {
    setRejectTarget(null)
    setRejectNote("")
  }

  function submitReject() {
    const t = rejectTarget
    closeReject()
    if (t) void decide(t, "reject", rejectNote)
  }

  const counts = {
    gate1: gates?.gate1.length ?? overview?.gates?.gate1 ?? 0,
    gate2: gates?.gate2.length ?? overview?.gates?.gate2 ?? 0,
  }

  if (!gates && loading) return <QueueSkeleton />
  if (!gates && error) {
    return (
      <div className="max-w-6xl mx-auto w-full">
        <Alert variant="destructive">
          <AlertTitle>Không tải được hàng chờ duyệt</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>{error}</span>
            <Button variant="outline" size="sm" className="w-fit" onClick={() => void loadGates()}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  const emptyDesc =
    "Pipeline tự chạy theo cron 8 lượt/ngày giờ VN — khi charter/bài mới sẵn sàng sẽ hiện tại đây để TB duyệt."

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4 md:space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4 md:gap-4">
        <TabsList className="grid h-auto w-full grid-cols-3 p-1">
          <TabsTrigger value="gate1" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 1
              <CountBadge n={counts.gate1} />
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Đề tài/Dự án</span>
          </TabsTrigger>
          <TabsTrigger value="gate2" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 2
              <CountBadge n={counts.gate2} />
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Bài viết</span>
          </TabsTrigger>
          <TabsTrigger value="gate3" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 3
              <Badge variant="secondary" className="text-[10px]">
                Phase 2
              </Badge>
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Sách</span>
          </TabsTrigger>
        </TabsList>

        {loading && gates && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            Đang làm mới hàng chờ…
          </p>
        )}

        {/* ── CỔNG 1 · Charter đề tài ─────────────────────────────────────── */}
        <TabsContent value="gate1" className="space-y-4 md:space-y-4">
          {gates && gates.gate1.length > 0 ? (
            gates.gate1.map((c) => (
              <CharterCardItem
                key={c.projectId}
                charter={c}
                busyId={busyId}
                busyAction={busyAction}
                onApprove={(t) => void decide(t, "approve")}
                onRequestChanges={openChanges}
                onReject={openReject}
              />
            ))
          ) : (
            <EmptyGate icon={ClipboardCheck} title="Cổng 1 — Không có gì chờ duyệt" desc={emptyDesc} />
          )}
        </TabsContent>

        {/* ── CỔNG 2 · Bài viết ───────────────────────────────────────────── */}
        <TabsContent value="gate2" className="space-y-4 md:space-y-4">
          {gates && gates.gate2.length > 0 ? (
            gates.gate2.map((a) => (
              <ArticleCardItem
                key={a.articleId}
                article={a}
                busyId={busyId}
                busyAction={busyAction}
                onApprove={(t) => void decide(t, "approve")}
                onRequestChanges={openChanges}
                onReject={openReject}
              />
            ))
          ) : (
            <EmptyGate icon={Newspaper} title="Cổng 2 — Không có gì chờ duyệt" desc={emptyDesc} />
          )}
        </TabsContent>

        {/* ── CỔNG 3 · Sách (Phase 2) ─────────────────────────────────────── */}
        <TabsContent value="gate3">
          <EmptyGate
            icon={BookOpen}
            title="Cổng 3 · Sách — Phase 2"
            desc="Book Binder + Leanpub thuộc Phase 2 — nhịp 1–2 tháng/lần (BB 2)."
            note={gates?.gate3Note ?? null}
          />
        </TabsContent>
      </Tabs>

      {/* ── Dialog "Yêu cầu sửa" — ghi chú bắt buộc ─────────────────────────── */}
      <Dialog open={changesTarget !== null} onOpenChange={(o) => (!o ? closeChanges() : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yêu cầu sửa — {changesTarget?.label}</DialogTitle>
            <DialogDescription>
              Ghi chú sẽ kèm phán quyết REQUEST_CHANGES — pipeline/Scout đọc và xử lý ở lượt chạy sau.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Textarea
              value={changesNote}
              onChange={(e) => {
                setChangesNote(e.target.value)
                setChangesError(null)
              }}
              placeholder="VD: Siết câu hỏi 2 — yêu cầu tiêu chí báo cáo sensitivity; giữ phạm vi 2018–2025; thêm 1 nguồn mồi 2024…"
              className="min-h-28"
              aria-label="Ghi chú cho pipeline/Scout"
            />
            {changesError && <p className="text-xs text-destructive">{changesError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeChanges} disabled={submitting}>
              Huỷ
            </Button>
            <Button onClick={() => void submitChanges()} disabled={submitting || !changesNote.trim()}>
              {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <SquarePen className="size-4" aria-hidden />}
              Gửi yêu cầu sửa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── AlertDialog "Từ chối" — xác nhận + ghi chú tuỳ chọn ─────────────── */}
      <AlertDialog open={rejectTarget !== null} onOpenChange={(o) => (!o ? closeReject() : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Từ chối — {rejectTarget?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              Phán quyết sẽ ghi vào sổ cổng{rejectTarget?.gate === 1 ? " và charter chuyển thành từ chối" : " và bài chuyển thành từ chối"}. Có thể
              kèm ghi chú (không bắt buộc).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Lý do từ chối (tuỳ chọn)…"
            className="min-h-20"
            aria-label="Ghi chú khi từ chối"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Huỷ</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button variant="destructive" onClick={submitReject} disabled={submitting}>
                {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <X className="size-4" aria-hidden />}
                Từ chối
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Components phụ
// ─────────────────────────────────────────────────────────────────────────────

function CountBadge({ n }: { n: number }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "px-1.5 tabular-nums text-[10px]",
        n > 0 ? "border-chart-4/40 bg-chart-4/10 text-chart-4" : "bg-paper text-muted-foreground",
      )}
    >
      {n}
    </Badge>
  )
}

function EmptyGate({
  icon: Icon,
  title,
  desc,
  note,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  desc: string
  note?: string | null
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
          <Icon className="size-6" aria-hidden />
        </span>
        <p className="font-medium">{title}</p>
        <p className="max-w-md text-sm text-muted-foreground">{desc}</p>
        {note && <p className="max-w-md text-xs text-muted-foreground/80">{note}</p>}
      </CardContent>
    </Card>
  )
}

// 3 nút phán quyết dùng chung cho charter + bài — disable cả 3 khi 1 đang chạy
function GateActions({
  target,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
  note,
}: {
  target: DecisionTarget
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
  note?: string
}) {
  const busy = busyId !== null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => onApprove(target)} disabled={busy}>
          {busyId === target.entityId && busyAction === "approve" ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Check className="size-4" aria-hidden />
          )}
          Duyệt
        </Button>
        <Button variant="outline" onClick={() => onRequestChanges(target)} disabled={busy}>
          <SquarePen className="size-4" aria-hidden />
          Yêu cầu sửa
        </Button>
        <Button
          variant="outline"
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => onReject(target)}
          disabled={busy}
        >
          <X className="size-4" aria-hidden />
          Từ chối
        </Button>
      </div>
      {note && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {note}
        </p>
      )}
    </div>
  )
}

// ── Thẻ charter (Cổng 1) — 6 trường charter ──────────────────────────────────

function CharterCardItem({
  charter,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
}: {
  charter: CharterCard
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
}) {
  const llmPct = charter.llmBudget > 0 ? Math.min(100, (charter.llmUsed / charter.llmBudget) * 100) : 0
  const target: DecisionTarget = { gate: 1, entityId: charter.projectId, label: charter.code }
  return (
    <Card className="gap-4">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-primary font-semibold text-primary-foreground">{charter.code}</Badge>
          <StatusBadge status={charter.gate?.decision ?? "pending"} />
          <span className="text-xs text-muted-foreground">đề xuất {relTime(charter.createdAt)}</span>
        </div>
        <CardTitle className="text-base leading-snug md:text-lg">{charter.title ?? "Đề tài chưa đặt tên"}</CardTitle>
        <div className="flex flex-wrap items-center gap-1.5">
          <DomainBadge domain={charter.domain} />
          <TierBadge tier={charter.productType} />
        </div>
        {charter.charterNote && (
          <p className="rounded-lg bg-accent/50 p-3 text-sm italic text-foreground/80">{charter.charterNote}</p>
        )}
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 md:grid-cols-2 md:gap-4">
          {/* ① Câu hỏi nghiên cứu */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">① Câu hỏi nghiên cứu</h4>
            <ul className="space-y-1.5">
              {charter.researchQuestions.map((q, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Badge variant="outline" className={cn("shrink-0 bg-paper text-muted-foreground", QTYPE_TONE[q.type])}>
                    {q.type}
                  </Badge>
                  <p className="text-sm leading-snug">{q.q}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* ② Phạm vi */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">② Phạm vi</h4>
            <p className="flex items-start gap-1.5 text-sm leading-snug">
              <Check className="mt-0.5 size-4 shrink-0 text-chart-2" aria-hidden />
              <span>
                <span className="font-medium text-chart-2">Trong: </span>
                {charter.scopeIn}
              </span>
            </p>
            <p className="flex items-start gap-1.5 text-sm leading-snug">
              <X className="mt-0.5 size-4 shrink-0 text-chart-4" aria-hidden />
              <span>
                <span className="font-medium text-chart-4">Ngoài: </span>
                {charter.scopeOut}
              </span>
            </p>
          </section>

          {/* ③ Từ khoá */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">③ Từ khoá</h4>
            <div className="flex flex-wrap gap-1.5">
              {charter.keywords.map((k) => (
                <Badge key={k} variant="outline" className="bg-paper text-muted-foreground">
                  {k}
                </Badge>
              ))}
            </div>
          </section>

          {/* ④ Nguồn mồi */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">④ Nguồn mồi</h4>
            <ul className="space-y-2">
              {charter.seedSources.map((s, i) => (
                <li key={i} className="text-sm">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {s.title}
                    {s.doi && (
                      <a
                        href={`https://doi.org/${s.doi}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-xs font-normal text-primary hover:underline"
                        aria-label={`Mở DOI nguồn mồi "${s.title}"`}
                      >
                        <ExternalLink className="size-3" aria-hidden />
                        doi.org
                      </a>
                    )}
                  </p>
                  {s.why && <p className="text-xs italic text-muted-foreground">{s.why}</p>}
                </li>
              ))}
            </ul>
          </section>

          {/* ⑤ Mốc */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">⑤ Mốc</h4>
            <ul className="space-y-1">
              {charter.milestones.map((m, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  {m.done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-chart-2" aria-hidden />
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />
                  )}
                  <span className={cn("flex-1", !m.done && "text-muted-foreground")}>{m.name}</span>
                  <Badge variant="outline" className="bg-paper text-[10px] tabular-nums text-muted-foreground">
                    {m.target}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>

          {/* ⑥ Trần LLM */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">⑥ Trần LLM</h4>
            <Progress value={llmPct} className="h-2" aria-label={`Trần LLM: đã dùng ${charter.llmUsed}/${charter.llmBudget}`} />
            <p className="text-xs tabular-nums text-muted-foreground">
              {fmtNumber(charter.llmUsed)} lệnh gọi / trần {fmtNumber(charter.llmBudget)} — chống vòng lặp (C2)
            </p>
          </section>
        </div>
      </CardContent>
      <Separator />
      <CardFooter>
        <GateActions
          target={target}
          busyId={busyId}
          busyAction={busyAction}
          onApprove={onApprove}
          onRequestChanges={onRequestChanges}
          onReject={onReject}
        />
      </CardFooter>
    </Card>
  )
}

// ── Thẻ bài (Cổng 2) — điểm rubric từng reviewer + đối chiếu claim→DOI ───────

function ArticleCardItem({
  article,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
}: {
  article: ArticleCard
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
}) {
  const target: DecisionTarget = { gate: 2, entityId: article.articleId, label: article.title }
  return (
    <Card className="gap-4">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-lg font-semibold leading-snug">{article.title}</CardTitle>
          {article.avgScore != null && <ScoreBadge score={article.avgScore} total={10} className="mt-0.5 shrink-0 text-base" />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <TierBadge tier={article.tier} />
          <LangBadge lang={article.lang} />
          <StatusBadge status={article.status} />
          {article.projectCode && (
            <Badge variant="outline" className="bg-paper font-mono text-[11px] text-muted-foreground">
              {article.projectCode}
            </Badge>
          )}
          <DomainBadge domain={article.domain ?? "social"} />
          {article.wordCount != null && (
            <span className="text-xs tabular-nums text-muted-foreground">{fmtNumber(article.wordCount)} từ</span>
          )}
        </div>
        {article.writtenBy && (
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            Viết bởi agent <span className="font-medium text-foreground/80">{article.writtenBy.role}</span>
            <span aria-hidden>·</span> {article.writtenBy.action} <span aria-hidden>·</span> {relTime(article.writtenBy.at)}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="rounded text-muted-foreground transition-colors hover:text-foreground"
                    aria-label="Lưu ý về người chấm"
                  >
                    <Info className="size-3.5" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-64 text-xs">
                  Người chấm ≠ người viết (BB 3.13) — hội đồng R1/R2/R3 chấm mù theo rubric 7 tiêu chí.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </p>
        )}
        {article.summary && <p className="line-clamp-2 text-sm text-muted-foreground">{article.summary}</p>}
      </CardHeader>

      <CardContent className="space-y-4 md:space-y-4">
        {/* 3 reviewer — bảng điểm rubric 7 tiêu chí */}
        <div className="grid gap-3 md:grid-cols-3">
          {article.reviews.map((r, i) => (
            <ReviewerCard key={i} review={r} />
          ))}
        </div>

        {/* Đối chiếu claim → DOI */}
        {article.claims.length > 0 && <ClaimsTable claims={article.claims} />}

        {/* Xem trước nội dung */}
        {article.contentPreview && <PreviewBlock content={article.contentPreview} />}
      </CardContent>

      <Separator />
      <CardFooter>
        <GateActions
          target={target}
          busyId={busyId}
          busyAction={busyAction}
          onApprove={onApprove}
          onRequestChanges={onRequestChanges}
          onReject={onReject}
          note="Duyệt bài → pha PUBLISH tự chạy nền: dịch VN + lên kế hoạch Medium/Blogger (dry-run)."
        />
      </CardFooter>
    </Card>
  )
}

function ReviewerCard({ review }: { review: ReviewCard }) {
  const scores = review.scores
  const fatal = Array.isArray(scores.fatal) ? scores.fatal : []
  return (
    <div className="space-y-2.5 rounded-lg border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{REVIEWER_LABELS[review.reviewer] ?? review.reviewer}</p>
        {review.verdict ? (
          <Check className="size-4 shrink-0 text-chart-2" aria-label="Đạt" />
        ) : (
          <X className="size-4 shrink-0 text-destructive" aria-label="Không đạt" />
        )}
      </div>
      <div className="flex items-center gap-2">
        <ScoreBadge score={review.total} />
        <span className="text-[11px] text-muted-foreground">{relTime(review.createdAt)}</span>
      </div>

      {fatal.length > 0 && (
        <Alert variant="destructive" className="py-2">
          <AlertTitle className="text-xs font-bold">ĐIỂM LIỆT</AlertTitle>
          <AlertDescription className="text-xs">
            <ul className="list-disc space-y-0.5 pl-4">
              {fatal.map((f, i) => (
                <li key={i}>{String(f)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        {RUBRIC.map((c) => {
          const s = asNumber(scores[c.key])
          const pct = s != null && c.weight > 0 ? Math.min(100, (s / c.weight) * 100) : 0
          const full = s != null && s >= c.weight
          return (
            <div key={c.key} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5">
              <p className="text-[11px] leading-tight text-muted-foreground">{c.short}</p>
              <p className="text-right text-[11px] tabular-nums text-muted-foreground">
                {s == null ? "—" : `${fmtScore(s)}/${c.weight}`}
              </p>
              <Progress
                value={pct}
                aria-label={`${c.short}: ${s ?? "—"}/${c.weight}`}
                className={cn(
                  "col-span-2 h-1.5",
                  full
                    ? "[&_[data-slot=progress-indicator]]:bg-chart-2"
                    : "[&_[data-slot=progress-indicator]]:bg-chart-4",
                )}
              />
            </div>
          )
        })}
      </div>

      {review.notes && (
        <p className="thin-scroll max-h-24 overflow-y-auto whitespace-pre-wrap border-t pt-2 text-xs text-muted-foreground">
          {review.notes}
        </p>
      )}
    </div>
  )
}

function ClaimsTable({ claims }: { claims: ClaimCard[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Đối chiếu claim → DOI ({claims.length})
      </h3>
      <ScrollArea className="max-h-96 rounded-lg border">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead className="min-w-56">Claim</TableHead>
              <TableHead>Nguồn</TableHead>
              <TableHead>Venue · năm</TableHead>
              <TableHead className="text-right">Trust</TableHead>
              <TableHead className="w-24">DOI</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {claims.map((c) => (
              <TableRow key={c.citationNo} className={cn(c.retracted && "bg-destructive/5")}>
                <TableCell className="align-top">
                  <Badge variant="outline" className="bg-paper tabular-nums text-muted-foreground">
                    [{c.citationNo}]
                  </Badge>
                </TableCell>
                <TableCell className="max-w-80 align-top text-sm leading-snug">{c.claimText ?? "—"}</TableCell>
                <TableCell className="align-top">
                  <p className="max-w-48 line-clamp-1 text-sm font-medium">{c.sourceTitle}</p>
                  {c.retracted && (
                    <Badge variant="destructive" className="mt-1">
                      RÚT HỒI — điểm liệt
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="align-top text-xs text-muted-foreground">
                  {c.venue ?? "—"}
                  {c.pubYear != null ? ` · ${c.pubYear}` : ""}
                </TableCell>
                <TableCell className="align-top text-right text-xs tabular-nums text-muted-foreground">
                  {c.trustScore ?? "—"}
                </TableCell>
                <TableCell className="align-top">
                  {c.doiUrl ? (
                    <Button asChild variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs">
                      <a
                        href={c.doiUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Mở DOI của trích dẫn ${c.citationNo} (${c.sourceTitle})`}
                      >
                        <ExternalLink className="size-3" aria-hidden />
                        doi.org
                      </a>
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </section>
  )
}

function PreviewBlock({ content }: { content: string }) {
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="group gap-1.5 text-muted-foreground hover:text-foreground">
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          Xem trước nội dung
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-1.5">
        <div className="thin-scroll max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-paper p-4 text-sm">
          {content}
        </div>
        <p className="text-[11px] text-muted-foreground">Toàn bài trong Thư viện sau khi duyệt.</p>
      </CollapsibleContent>
    </Collapsible>
  )
}

function QueueSkeleton() {
  return (
    <div className="max-w-6xl mx-auto w-full space-y-4 md:space-y-4" aria-busy="true" aria-label="Đang tải hàng chờ duyệt">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  )
}
