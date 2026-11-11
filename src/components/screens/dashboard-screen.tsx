"use client"
// MÀN: Bảng điều khiển — "Hôm nay" (BB 9.2): TB mở dashboard buổi sáng, đi nhanh vào việc.
// Thẻ số nhanh · việc cần làm · pipeline step machine · chạy pha tay · nguồn mới nổi · lượt xem + hoạt động agent.
import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useAppStore, type TabId } from "@/lib/store"
import { apiPost } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { StatusBadge } from "@/components/app/badges"
import { fmtDateTimeVN, fmtNumber, relTime } from "@/components/app/format"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Activity,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Cloud,
  Compass,
  Cpu,
  Database,
  Eye,
  ExternalLink,
  FileText,
  FlaskConical,
  Image,
  Info,
  Languages,
  ListChecks,
  LoaderCircle,
  MoonStar,
  Network,
  Newspaper,
  PenLine,
  Play,
  Rss,
  Scale,
  Search,
  Send,
  Server,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { JobDTO, OverviewResponse, PlatformEntry, PlatformStatus, PlatformsResponse } from "@/lib/types"

// ─────────────────────────────────────────────────────────────────────────────
// Hằng số nhãn/icon dùng chung trong màn
// ─────────────────────────────────────────────────────────────────────────────

type IconType = React.ComponentType<{ className?: string }>

const PHASE_META: Record<string, { label: string; icon: IconType }> = {
  ingest: { label: "Ingest", icon: Database },
  scout: { label: "Scout", icon: Compass },
  research: { label: "Research", icon: FlaskConical },
  review: { label: "Review", icon: Eye },
  publish: { label: "Publish", icon: Send },
  consolidate: { label: "Consolidate", icon: MoonStar },
}

const PHASES: { key: string; short: string; label: string; icon: IconType; desc: string }[] = [
  { key: "ingest", short: "INGEST", label: "Ingest", icon: Database, desc: "Nạp nguồn mới theo các truy vấn OpenAlex" },
  { key: "scout", short: "SCOUT", label: "Scout", icon: Compass, desc: "Đề xuất charter đề tài từ kho nguồn" },
  { key: "research", short: "RESEARCH", label: "Research", icon: FlaskConical, desc: "Viết bài theo charter (có thể 30–90 giây)" },
  { key: "review", short: "REVIEW", label: "Review", icon: Eye, desc: "Hội đồng R1/R2/R3 chấm mù (có thể 30–90 giây)" },
  { key: "publish", short: "PUBLISH", label: "Publish", icon: Send, desc: "Dịch VN + lên kế hoạch Medium/Blogger (có thể 30–90 giây)" },
  { key: "consolidate", short: "CONSOLIDATE", label: "Consolidate", icon: MoonStar, desc: "Tổng hợp đêm: rà nguồn rút hồi + bộ nhớ" },
]

const STEP_ICON: Record<string, IconType> = {
  done: CheckCircle2,
  failed: XCircle,
  running: LoaderCircle,
  skipped: Circle,
  pending: Circle,
  queued: Circle,
}
const STEP_TONE: Record<string, string> = {
  done: "text-chart-2",
  failed: "text-destructive",
  running: "text-chart-4",
  skipped: "text-muted-foreground/50",
  pending: "text-muted-foreground/50",
  queued: "text-muted-foreground/50",
}

const AGENT_ICON: Record<string, IconType> = {
  scout: Compass,
  writer: PenLine,
  r1: Scale,
  r2: Scale,
  r3: Scale,
  translator: Languages,
  publisher: Send,
  consolidator: MoonStar,
  lead: Compass,
  researcher: Search,
  fact_checker: ShieldCheck,
}

const SOURCE_KIND_LABELS: Record<string, string> = {
  paper: "Bài báo",
  dataset: "Dữ liệu",
  report: "Báo cáo",
  thesis: "Luận án",
  news: "Tin",
  preprint: "Bản thảo trước",
}

const SUMMARY_LABELS: Record<string, string> = {
  newSources: "nguồn mới",
  newNodes: "node mới",
  newEdges: "cạnh mới",
  totalFetched: "kết quả gọi về",
  revivedSteps: "step phục hồi",
  proposed: "charter đề xuất",
  inserted: "charter ghi",
  processed: "bài xử lý",
  reviewed: "bài chấm",
  published: "kết quả publish",
  scheduled: "lượt lên lịch",
  avg: "điểm TB",
  claims: "claim",
  wordCount: "từ",
  checked: "nguồn rà",
  retractedFound: "rút hồi mới",
  runs: "lượt chạy",
  themes: "theme",
  sources: "nguồn",
  nodes: "node",
  edges: "cạnh",
  articles: "bài",
  recheck: "rà nguồn",
  memory: "bộ nhớ",
  stats: "kho",
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper
// ─────────────────────────────────────────────────────────────────────────────

type PhaseRunResult = { jobId: string; phase: string; summary: Record<string, unknown> }

// Rút gọn JSON summary của pha thành câu tiếng Việt — không dump JSON thô
function fmtPhaseSummary(summary: Record<string, unknown>): string {
  const parts: string[] = []
  for (const [key, val] of Object.entries(summary)) {
    if (val == null) continue
    const label = SUMMARY_LABELS[key]
    if (typeof val === "number") {
      if (label) parts.push(`${label}: ${fmtNumber(val)}`)
    } else if (Array.isArray(val)) {
      if (label) parts.push(`${label}: ${val.length}`)
    } else if (typeof val === "object") {
      if (!label) continue
      const subs: string[] = []
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (typeof v === "number" && SUMMARY_LABELS[k] && subs.length < 3) {
          subs.push(`${fmtNumber(v)} ${SUMMARY_LABELS[k]}`)
        }
      }
      if (subs.length > 0) parts.push(`${label} — ${subs.join(" · ")}`)
    }
  }
  return parts.length > 0 ? parts.join(" · ") : "Hoàn tất, không có số liệu thay đổi"
}

// Tên step ngắn: lấy đoạn sau dấu ":" cuối ("ingest:social:truy vấn…" → "truy vấn…")
function stepShort(name: string): string {
  const parts = name.split(":")
  return parts[parts.length - 1] || name
}

// Đọc màu chart token theo theme hiện hành (recharts cần giá trị màu cụ thể)
function useChartToken(tokenName: string, fallback: string): string {
  const { resolvedTheme } = useTheme()
  const [color, setColor] = useState(fallback)
  useEffect(() => {
    let cancelled = false
    // đọc style qua rAF callback — tránh setState đồng bộ trong effect (cascading render)
    const raf = requestAnimationFrame(() => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(tokenName).trim()
      if (!cancelled && raw) setColor(raw)
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [tokenName, resolvedTheme])
  return color
}

function AgentIcon({ role, className }: { role: string; className?: string }) {
  const Icon = AGENT_ICON[role] ?? Bot
  return <Icon className={className} aria-hidden />
}

// ─────────────────────────────────────────────────────────────────────────────
// MÀN CHÍNH
// ─────────────────────────────────────────────────────────────────────────────

export function DashboardScreen() {
  const { overview, refreshOverview, setTab } = useAppStore()
  const { toast } = useToast()
  const [busyPhase, setBusyPhase] = useState<string | null>(null)
  const chartColor = useChartToken("--chart-1", "#1a6f63")

  async function runPhaseNow(phase: string) {
    const meta = PHASES.find((p) => p.key === phase)
    setBusyPhase(phase)
    try {
      const res = await apiPost<PhaseRunResult>("/api/pipeline", { phase })
      toast({
        title: `Pha ${meta?.label ?? phase} xong`,
        description: fmtPhaseSummary(res.summary ?? {}),
      })
    } catch (e) {
      toast({
        title: `Pha ${meta?.label ?? phase} lỗi`,
        description: (e as Error).message,
        variant: "destructive",
      })
    } finally {
      setBusyPhase(null)
      void refreshOverview()
    }
  }

  if (!overview) return <DashboardSkeleton />
  const ov = overview satisfies OverviewResponse

  const go = (t: TabId) => () => setTab(t)
  const byStatus = ov.articles.byStatus ?? {}

  const activeJobs = ov.pipeline.activeJobs
  const todos: { icon: IconType; text: string; onClick?: () => void; spin?: boolean }[] = []
  if (ov.gates.gate1 > 0) {
    todos.push({ icon: ClipboardCheck, text: `Duyệt ${ov.gates.gate1} charter đề tài (Cổng 1)`, onClick: go("queue") })
  }
  if (ov.gates.gate2 > 0) {
    todos.push({ icon: Newspaper, text: `Duyệt ${ov.gates.gate2} bài đã chấm (Cổng 2)`, onClick: go("queue") })
  }
  if (activeJobs.length > 0) {
    todos.push({
      icon: LoaderCircle,
      spin: true,
      text: `Pipeline đang chạy: ${activeJobs.map((j) => PHASE_META[j.jobType]?.label ?? j.jobType).join(", ")}`,
    })
  }

  return (
    <div className="max-w-6xl mx-auto w-full space-y-6">
      <p className="text-xs text-muted-foreground">
        Dữ liệu cập nhật {fmtDateTimeVN(ov.today)} · tự làm mới mỗi 60 giây
      </p>

      {/* ── 1. Hàng thẻ số nhanh ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-6">
        <StatCard label="Chờ Cổng 1" value={ov.gates.gate1} icon={ClipboardCheck} sub="Charter đề tài" onClick={go("queue")} />
        <StatCard label="Chờ Cổng 2" value={ov.gates.gate2} icon={Newspaper} sub="Bài đã chấm mù" onClick={go("queue")} />
        <StatCard
          label="Chờ Cổng 3"
          value={ov.gates.gate3}
          icon={BookOpen}
          sub="Sách — Phase 2"
          onClick={go("queue")}
          title="Cổng 3 (Sách) thuộc Phase 2 — hiện luôn trống"
        />
        <StatCard
          label="Nguồn"
          value={fmtNumber(ov.sources.total)}
          icon={Database}
          sub={`+${fmtNumber(ov.sources.newLast7d)} trong 7 ngày`}
          onClick={go("library")}
        />
        <StatCard
          label="Bài viết"
          value={fmtNumber(ov.articles.total)}
          icon={FileText}
          sub={`${fmtNumber(byStatus.published ?? 0)} đăng · ${fmtNumber(byStatus.scheduled ?? 0)} lịch · ${fmtNumber(byStatus.pending_gate2 ?? 0)} chờ C2`}
          onClick={go("queue")}
        />
        <StatCard
          label="Lượt xem 7 ngày"
          value={fmtNumber(ov.metrics.views7d)}
          icon={Eye}
          sub={`${fmtNumber(ov.metrics.reads7d)} đọc · ${fmtNumber(ov.metrics.engagements7d)} tương tác`}
          onClick={go("schedule")}
        />
      </div>

      {/* ── 1.5. Nguồn thông tin + Nền tảng đăng bài + Hạ tầng dữ liệu ─────── */}
      <PlatformsGrid />

      {/* ── 2 + 3. Việc cần làm + Pipeline (step machine) ─────────────────── */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="size-4 text-primary" aria-hidden />
              Việc cần làm hôm nay
            </CardTitle>
            <CardDescription>Danh sách sinh từ dữ liệu pipeline và 3 cổng duyệt</CardDescription>
          </CardHeader>
          <CardContent>
            {todos.length === 0 ? (
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-chart-2" aria-hidden />
                Không có việc chờ — pipeline 6 mốc cron tự chạy theo lịch giờ VN.
              </p>
            ) : (
              <ul className="space-y-1">
                {todos.map((t, i) => (
                  <li key={i} className="flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-accent/60">
                    <t.icon className={cn("size-4 shrink-0 text-primary", t.spin && "animate-spin")} aria-hidden />
                    <p className="min-w-0 flex-1 text-sm">{t.text}</p>
                    {t.onClick && (
                      <Button variant="ghost" size="sm" className="gap-0.5 text-primary" onClick={t.onClick}>
                        Đi tới
                        <ChevronRight className="size-3.5" aria-hidden />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" aria-hidden />
              Pipeline
            </CardTitle>
            <CardDescription>Step machine 6 pha — ghi lại từng lượt chạy</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Đang chạy</h3>
              {activeJobs.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-chart-2" aria-hidden />
                  Không có pha nào đang chạy
                </p>
              ) : (
                <div className="space-y-2">
                  {activeJobs.map((j) => (
                    <JobRow key={j.id} job={j} />
                  ))}
                </div>
              )}
            </section>
            <Separator />
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lượt chạy gần nhất</h3>
              <ScrollArea className="max-h-64">
                <div className="space-y-2.5 pr-3">
                  {ov.pipeline.recentJobs.map((j) => (
                    <JobRow key={j.id} job={j} />
                  ))}
                </div>
              </ScrollArea>
            </section>
          </CardContent>
        </Card>
      </div>

      {/* ── 4. Chạy pha ngay ─────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Play className="size-4 text-primary" aria-hidden />
            Chạy pha ngay
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="rounded text-muted-foreground transition-colors hover:text-foreground"
                    aria-label="Về lịch cron tự chạy"
                  >
                    <Info className="size-3.5" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-64 text-xs">
                  Cron 8 lượt giờ VN tự chạy mỗi ngày (05:30/06:00/06:30/07:30/08:30/09:00/15:00/23:00) — nút này để chạy tay ngay.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </CardTitle>
          <CardDescription>
            Pha research/publish có thể mất 30–90 giây (LLM) — nút hiện &quot;đang chạy...&quot; đến khi xong.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {PHASES.map((p) => (
              <Button
                key={p.key}
                variant="outline"
                className="h-9"
                title={p.desc}
                disabled={busyPhase !== null}
                onClick={() => void runPhaseNow(p.key)}
                aria-label={`Chạy pha ${p.label}: ${p.desc}`}
              >
                {busyPhase === p.key ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : (
                  <p.icon className="size-4 shrink-0" aria-hidden />
                )}
                <span className="truncate">{busyPhase === p.key ? "đang chạy..." : p.short}</span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── 5. Nguồn mới nổi ──────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="size-4 text-primary" aria-hidden />
            Nguồn mới nổi
          </CardTitle>
          <CardDescription>
            {fmtNumber(ov.sources.total)} nguồn trong kho · 8 mới nhất (trust 1.0 = DOI sống, không rút hồi)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea className="max-h-72">
            <ul className="space-y-0.5 pr-3">
              {ov.sources.recent.map((s) => (
                <li key={s.id} className="flex items-start gap-2 rounded-lg p-2 transition-colors hover:bg-accent/60">
                  <Badge variant="outline" className="mt-0.5 shrink-0 bg-paper tabular-nums text-muted-foreground">
                    {s.trustScore ?? "—"}
                  </Badge>
                  <Badge variant="outline" className="mt-0.5 shrink-0 bg-paper text-muted-foreground">
                    {SOURCE_KIND_LABELS[s.sourceKind] ?? s.sourceKind}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-medium">{s.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.venue ?? "—"}
                      {s.pubDate ? ` · ${new Date(s.pubDate).getFullYear()}` : ""}
                    </p>
                    {s.retracted && (
                      <Badge variant="destructive" className="mt-1">
                        RÚT HỒI
                      </Badge>
                    )}
                  </div>
                  {s.doi && (
                    <a
                      href={`https://doi.org/${s.doi}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 shrink-0 text-muted-foreground transition-colors hover:text-primary"
                      aria-label={`Mở DOI của nguồn "${s.title}"`}
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* ── 6. Lượt xem 14 ngày + hoạt động agent ──────────────────────────── */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="size-4 text-primary" aria-hidden />
              Lượt xem 14 ngày
            </CardTitle>
            <CardDescription>
              7 ngày: {fmtNumber(ov.metrics.views7d)} xem · {fmtNumber(ov.metrics.reads7d)} đọc ·{" "}
              {fmtNumber(ov.metrics.engagements7d)} tương tác
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[140px] w-full" role="img" aria-label="Biểu đồ đường: lượt xem theo ngày">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ov.metrics.series} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="text-border/60" stroke="currentColor" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(d: string) => {
                      const parts = d.split("-")
                      return `${parts[2] ?? ""}/${parts[1] ?? ""}`
                    }}
                  />
                  <YAxis tickLine={false} axisLine={false} width={36} tick={{ fontSize: 10 }} />
                  <ChartTooltip content={<ViewsChartTip />} />
                  <Line type="monotone" dataKey="views" stroke={chartColor} strokeWidth={2} dot={false} activeDot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="size-4 text-primary" aria-hidden />
              Hoạt động agent
            </CardTitle>
            <CardDescription>10 lượt chạy gần nhất của lực lượng agent</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="max-h-72">
              <ul className="space-y-3 pr-3">
                {ov.activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                      <AgentIcon role={a.agentRole} className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline gap-1.5 text-sm">
                        <span className="font-medium">{a.action}</span>
                      </p>
                      {a.resultSummary && <p className="line-clamp-2 text-xs text-muted-foreground">{a.resultSummary}</p>}
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">{relTime(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Components phụ (đặt sau function chính)
// ─────────────────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  onClick,
  title,
}: {
  label: string
  value: string | number
  sub?: string
  icon: IconType
  onClick?: () => void
  title?: string
}) {
  return (
    <Card
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault()
          onClick()
        }
      }}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={title}
      aria-label={onClick ? `${label}: đi tới mục liên quan` : undefined}
      className={cn(
        "cursor-pointer transition-all hover:-translate-y-1 hover:bg-accent/60 hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.7),0_16px_32px_-14px_oklch(0.3_0.05_145/0.32)] active:translate-y-0",
        onClick && "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        </div>
        <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight">{value}</p>
        {sub && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Ô "Nguồn thông tin" + "Nền tảng đăng bài" + "Hạ tầng dữ liệu" — dữ liệu từ /api/platforms
// ─────────────────────────────────────────────────────────────────────────────
const PLATFORM_STATUS_META: Record<PlatformStatus, { label: string; className: string }> = {
  active: { label: "Hoạt động", className: "border-chart-2/40 bg-chart-2/10 text-chart-2" },
  connected: { label: "Đã kết nối", className: "border-chart-2/40 bg-chart-2/10 text-chart-2" },
  "no-key": { label: "Chưa có key", className: "border-chart-3/50 bg-chart-3/15 text-chart-4" },
  pending: { label: "Chờ hoàn tất", className: "border-chart-3/50 bg-chart-3/15 text-chart-4" },
  "not-connected": { label: "Chưa kết nối", className: "border-border bg-muted text-muted-foreground" },
  planned: { label: "Kế hoạch", className: "border-border bg-muted text-muted-foreground" },
}

const SOURCE_ROW_ICON: Record<string, IconType> = {
  openalex: Search,
  crossref: ShieldCheck,
  s2: BookOpen,
  eupmc: FlaskConical,
  arxiv: FileText,
  hf: Bot,
  internal: Database,
}

const PUBLISH_ROW_ICON: Record<string, IconType> = {
  blogger: PenLine,
  medium: Newspaper,
  r2: Image,
}

const DB_ROW_ICON: Record<string, IconType> = {
  supabase: Database,
  r2store: Cloud,
  pgvector: Network,
  nim: Cpu,
}

function PlatformRow({ p, fallbackIcon }: { p: PlatformEntry; fallbackIcon: IconType }) {
  const meta = PLATFORM_STATUS_META[p.status] ?? PLATFORM_STATUS_META.planned
  const Icon = DB_ROW_ICON[p.id] ?? SOURCE_ROW_ICON[p.id] ?? PUBLISH_ROW_ICON[p.id] ?? fallbackIcon
  return (
    <li className="flex items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-accent/60">
      <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary shadow-[inset_0_1px_0_0_color-mix(in_oklab,white_45%,transparent),0_2px_0_0_color-mix(in_oklab,var(--primary)_22%,white)]">
        <Icon className="size-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm font-semibold">{p.name}</p>
          <Badge variant="outline" className={cn("px-1.5 text-[10.5px]", meta.className)}>
            {meta.label}
          </Badge>
          {p.dryRun && p.status === "connected" && (
            <Badge variant="outline" className="border-chart-3/50 bg-chart-3/15 px-1.5 text-[10.5px] text-chart-4">
              Dry-run
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{p.detail}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {p.kind && <span className="text-muted-foreground/80">{p.kind}</span>}
          {p.metric && <span className="font-semibold text-primary">{p.metric}</span>}
          {p.url && (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1 break-all text-primary transition-opacity hover:opacity-80 hover:underline"
            >
              <ExternalLink className="size-3" aria-hidden />
              {p.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          )}
        </div>
      </div>
    </li>
  )
}

function PlatformsGrid() {
  const [data, setData] = useState<PlatformsResponse | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetch("/api/platforms", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<PlatformsResponse>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => {
        if (alive && d && Array.isArray(d.sources) && Array.isArray(d.publish)) setData(d)
        else if (alive) setFailed(true)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  if (failed) {
    return (
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Card>
          <CardContent className="text-sm text-muted-foreground">Không tải được danh sách nguồn thông tin.</CardContent>
        </Card>
        <Card>
          <CardContent className="text-sm text-muted-foreground">Không tải được danh sách nền tảng đăng bài.</CardContent>
        </Card>
        <Card>
          <CardContent className="text-sm text-muted-foreground">Không tải được danh sách hạ tầng dữ liệu.</CardContent>
        </Card>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        {[0, 1, 2].map((c) => (
          <Card key={c}>
            <CardContent className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  return (
    <div className="grid gap-4 md:gap-6 lg:grid-cols-2 2xl:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Rss className="size-4 text-primary" aria-hidden />
            Nguồn thông tin
          </CardTitle>
          <CardDescription>Kênh cấp dữ liệu nghiên cứu cho pipeline mỗi ngày</CardDescription>
        </CardHeader>
        <CardContent className="py-0">
          <ScrollArea className="max-h-[26rem]">
            <ul className="-my-2">
              {data.sources.map((s) => (
                <PlatformRow key={s.id} p={s} fallbackIcon={Database} />
              ))}
            </ul>
          </ScrollArea>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="size-4 text-primary" aria-hidden />
            Nền tảng đăng bài
          </CardTitle>
          <CardDescription>Kênh phát hành nội dung sau khi TB duyệt cổng cuối</CardDescription>
        </CardHeader>
        <CardContent className="py-0">
          <ScrollArea className="max-h-[26rem]">
            <ul className="-my-2">
              {data.publish.map((p) => (
                <PlatformRow key={p.id} p={p} fallbackIcon={Send} />
              ))}
            </ul>
          </ScrollArea>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="size-4 text-primary" aria-hidden />
            Hạ tầng dữ liệu
          </CardTitle>
          <CardDescription>Database &amp; dịch vụ lưu trữ đang vận hành</CardDescription>
        </CardHeader>
        <CardContent className="py-0">
          <ScrollArea className="max-h-[26rem]">
            <ul className="-my-2">
              {(data.databases ?? []).map((d) => (
                <PlatformRow key={d.id} p={d} fallbackIcon={Server} />
              ))}
            </ul>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}

function JobRow({ job }: { job: JobDTO }) {
  const meta = PHASE_META[job.jobType] ?? { label: job.jobType, icon: Bot }
  return (
    <div className="glossy space-y-1.5 rounded-lg border bg-card p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <meta.icon className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="text-sm font-medium">{meta.label}</span>
        <StatusBadge status={job.status} />
        {job.projectCode && (
          <Badge variant="outline" className="bg-paper font-mono text-[11px] text-muted-foreground">
            {job.projectCode}
          </Badge>
        )}
        <span className="ml-auto whitespace-nowrap text-[11px] text-muted-foreground">{relTime(job.createdAt)}</span>
      </div>
      {job.steps.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {job.steps.map((s, i) => {
            const StepIcon = STEP_ICON[s.status] ?? Circle
            return (
              <span
                key={i}
                title={`${s.name}${s.error ? ` — ${s.error}` : ""}`}
                className="inline-flex max-w-52 items-center gap-1 rounded border bg-paper px-1.5 py-0.5"
              >
                <StepIcon
                  className={cn("size-3 shrink-0", STEP_TONE[s.status] ?? "text-muted-foreground/50", s.status === "running" && "animate-spin")}
                  aria-hidden
                />
                <span className="truncate text-[10px] text-muted-foreground">{stepShort(s.name)}</span>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

type ChartTipProps = {
  active?: boolean
  payload?: { value?: number | string | (number | string)[] }[]
  label?: string
}

function ViewsChartTip({ active, payload, label }: ChartTipProps) {
  if (!active || !payload || payload.length === 0) return null
  const raw = payload[0].value
  const v = Array.isArray(raw) ? raw[0] : raw
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-sm">
      <p className="text-muted-foreground">{label ?? ""}</p>
      <p className="font-semibold tabular-nums">{fmtNumber(typeof v === "number" ? v : Number(v ?? 0))} lượt xem</p>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="max-w-6xl mx-auto w-full space-y-6" aria-busy="true" aria-label="Đang tải bảng điều khiển">
      <Skeleton className="h-4 w-64" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  )
}
