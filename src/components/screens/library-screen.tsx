"use client"
// MÀN: Thư viện ⭐ (BB 9.2) — lọc từ ngày–đến ngày + chip nhanh · trình đọc serif · chú thích nguồn bấm ra DOI
import { useEffect, useMemo, useState } from "react"
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Languages,
  MessageCircle,
  RotateCcw,
  Search,
  SearchX,
  Users,
  XCircle,
} from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { api } from "@/lib/api-client"
import { STATUS_LABELS } from "@/lib/labels"
import { DomainBadge, LangBadge, PlatformBadge, ScoreBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtDateInputVN, fmtDateVN, fmtDateTimeVN, fmtNumber, relTime } from "@/components/app/format"
import { Reader } from "@/components/app/reader"
import type { ArticleDetail, LibraryResponse, ProjectsResponse } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

// ── Chip nhanh khoảng thời gian ──────────────────────────────────────────
type QuickId = "7d" | "30d" | "qtr" | "all"
const QUICK_CHIPS: { id: QuickId; label: string }[] = [
  { id: "7d", label: "7 ngày" },
  { id: "30d", label: "30 ngày" },
  { id: "qtr", label: "Quý này" },
  { id: "all", label: "Tất cả" },
]

const STATUS_OPTIONS = ["published", "scheduled", "pending_gate2", "board_review", "draft", "revision", "rejected"]
const DOMAIN_OPTIONS: { value: string; label: string }[] = [
  { value: "formal", label: "Hình thức" },
  { value: "life", label: "Sự sống" },
  { value: "social", label: "Xã hội" },
  { value: "applied", label: "Ứng dụng" },
]

function quickRange(id: QuickId): { from: string; to: string } {
  if (id === "all") return { from: "", to: "" }
  const today = new Date()
  const to = fmtDateInputVN(today)
  if (id === "7d" || id === "30d") {
    const d = new Date(today)
    d.setDate(d.getDate() - (id === "7d" ? 6 : 29))
    return { from: fmtDateInputVN(d), to }
  }
  // quý hiện tại
  const qStart = Math.floor(today.getMonth() / 3) * 3
  return { from: fmtDateInputVN(new Date(today.getFullYear(), qStart, 1)), to }
}

// ── Biểu đồ số liệu mini (views theo ngày, màu theo nền tảng) ─────────────
type MetricRow = ArticleDetail["metrics"][number]

function MetricsChart({ platform, rows }: { platform: string; rows: MetricRow[] }) {
  const data = rows.map((m) => ({
    label: new Date(m.metricDate).toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      timeZone: "Asia/Ho_Chi_Minh",
    }),
    views: m.views,
  }))
  const color = platform === "blogger" ? "var(--chart-4)" : "var(--chart-1)"
  return (
    <div className="h-[120px] w-full" role="img" aria-label="Biểu đồ lượt xem theo ngày">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={32} />
          <Tooltip
            formatter={(value) => [`${fmtNumber(value as number)} lượt xem`, "Lượt xem"]}
            labelFormatter={(l) => `Ngày ${l}`}
            contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", fontSize: 12 }}
          />
          <Line type="monotone" dataKey="views" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function MetricStat({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-card p-2.5 space-y-0.5">
      <Icon className="size-3.5 text-primary" aria-hidden />
      <div className="text-base font-semibold tabular-nums leading-none">{fmtNumber(value)}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  )
}

// ── Trình đọc bài trong dialog ────────────────────────────────────────────
function ReaderDialog({ slug, onClose, onSwitch }: { slug: string | null; onClose: () => void; onSwitch: (slug: string) => void }) {
  const [detail, setDetail] = useState<ArticleDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    // setters qua microtask — tránh setState đồng bộ trong effect (cascading render)
    Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setLoading(true)
          setError(null)
          setDetail(null)
        }
      })
      .then(() => api<ArticleDetail>(`/api/library/${slug}`))
      .then((d) => {
        if (!cancelled) setDetail(d)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  const metricPlatforms = useMemo(() => Array.from(new Set((detail?.metrics ?? []).map((m) => m.platform))), [detail])

  const totals = useMemo(() => {
    const latest = new Map<string, MetricRow>()
    for (const m of detail?.metrics ?? []) latest.set(m.platform, m) // metrics asc → cuối cùng = mới nhất
    let views = 0
    let reads = 0
    let engagements = 0
    let followers = 0
    latest.forEach((m) => {
      views += m.views
      reads += m.reads
      engagements += m.engagements
      followers += m.followers
    })
    return { views, reads, engagements, followers }
  }, [detail])

  return (
    <Dialog open={!!slug} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-3xl w-[95vw] h-[90vh] gap-0 p-0 flex flex-col overflow-hidden"
        aria-describedby={undefined}
      >
        {/* DialogTitle luôn present (kể cả skeleton) — Radix a11y yêu cầu; khi có bài thì title thật nằm ở header */}
        {!detail && <DialogTitle className="sr-only">Trình đọc bài viết</DialogTitle>}
        {loading && (
          <div className="space-y-3 p-4" aria-label="Đang tải bài">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}
        {!loading && error && (
          <div className="p-4">
            <Alert variant="destructive">
              <AlertTitle>Không tải được bài</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        )}
        {!loading && detail && (
          <>
            <DialogHeader className="p-4 md:p-4 pb-3 border-b space-y-2 text-left shrink-0">
              <DialogTitle className="font-serif font-semibold text-lg md:text-base leading-snug">{detail.title}</DialogTitle>
              {/* DialogDescription chỉ chứa sr-only — phần thị giác dùng div để tránh div lồng trong <p> */}
              <DialogDescription className="sr-only">Chi tiết bài viết và chú thích nguồn</DialogDescription>
              <div className="space-y-2 text-left">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={detail.status} />
                  <TierBadge tier={detail.tier} />
                  <LangBadge lang={detail.lang} />
                  {detail.publish.map((p) => (
                    <PlatformBadge key={p.platform} platform={p.platform} />
                  ))}
                  {detail.projectCode && <Badge variant="outline" className="font-mono text-[11px]">{detail.projectCode}</Badge>}
                  {detail.domain && <DomainBadge domain={detail.domain} />}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span>{fmtNumber(detail.wordCount)} từ</span>
                  <span className="text-muted-foreground">tạo {fmtDateVN(detail.createdAt)}</span>
                  {detail.publishedAt && <span className="text-muted-foreground">đăng {fmtDateVN(detail.publishedAt)}</span>}
                  {detail.githubPath && (
                    <span className="font-mono text-[11px] text-muted-foreground inline-flex items-center gap-1">
                      <FileText className="size-3" aria-hidden />
                      {detail.githubPath}
                    </span>
                  )}
                </div>
                {(detail.translations.length > 0 || detail.parent) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {detail.parent && (
                      <Button variant="outline" size="sm" className="h-8" onClick={() => onSwitch(detail.parent?.slug ?? "")}>
                        <Languages className="size-4" />
                        Mở bài gốc
                      </Button>
                    )}
                    {detail.translations.map((t) => (
                      <Button key={t.slug} variant="outline" size="sm" className="h-8" onClick={() => onSwitch(t.slug)}>
                        <Languages className="size-4" />
                        Mở bản {t.lang === "vi" ? "VI" : "EN"}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </DialogHeader>
            <div className="flex-1 min-h-0">
              <ScrollArea className="h-full thin-scroll">
                <div className="px-4 md:px-6 py-4 md:py-4 space-y-3">
                  {detail.contentMd ? (
                    <Reader contentMd={detail.contentMd} />
                  ) : (
                    <p className="text-sm text-muted-foreground italic">Bài chưa có nội dung hiển thị.</p>
                  )}

                  {/* Chú thích nguồn — bấm ra DOI */}
                  {detail.sources.length > 0 && (
                    <Card className="p-4 md:p-4 gap-3">
                      <h3 className="text-sm font-semibold">Chú thích nguồn — bấm ra DOI</h3>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs text-muted-foreground">[n]</TableHead>
                            <TableHead className="text-xs text-muted-foreground">Nhận định</TableHead>
                            <TableHead className="text-xs text-muted-foreground">Nguồn</TableHead>
                            <TableHead className="text-xs text-muted-foreground">Độ tin cậy</TableHead>
                            <TableHead className="text-xs text-muted-foreground">DOI</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detail.sources.map((s, si) => (
                            // FIX BB 29: 1 nguồn có thể đỡ nhiều claim (cùng [n]) → key ghép số + index
                            <TableRow key={`${s.citationNo}-${si}`}>
                              <TableCell>
                                <Badge variant="outline" className="font-mono tabular-nums">[{s.citationNo}]</Badge>
                              </TableCell>
                              <TableCell className="max-w-[200px] whitespace-normal">
                                <span className="text-xs line-clamp-2">{s.claimText ?? "—"}</span>
                              </TableCell>
                              <TableCell className="max-w-[260px] whitespace-normal">
                                <div className="space-y-1">
                                  <div className="text-xs font-medium line-clamp-1">{s.sourceTitle}</div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {s.venue ?? "—"}
                                    {s.pubYear ? ` · ${s.pubYear}` : ""}
                                  </div>
                                  {s.retracted && (
                                    <Badge variant="destructive" className="text-[10px]">RÚT HỒI</Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">{s.trustScore != null ? s.trustScore.toFixed(2) : "—"}</TableCell>
                              <TableCell>
                                {s.doiUrl ? (
                                  <a
                                    href={s.doiUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                                    aria-label={`Mở DOI của nguồn ${s.citationNo}`}
                                  >
                                    DOI <ExternalLink className="size-3" aria-hidden />
                                  </a>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Card>
                  )}

                  {/* Hội đồng chấm */}
                  {detail.reviews.length > 0 && (
                    <Card className="p-4 md:p-4 gap-3">
                      <h3 className="text-sm font-semibold">Hội đồng chấm mù</h3>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {detail.reviews.map((r) => (
                          <div key={r.reviewer} className="rounded-lg border p-3 space-y-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold">{r.reviewer}</span>
                              <ScoreBadge score={r.total} />
                              {r.verdict ? (
                                <CheckCircle2 className="size-4 text-chart-2" aria-label="Đạt" />
                              ) : (
                                <XCircle className="size-4 text-destructive" aria-label="Không đạt" />
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-3">{r.notes ?? "—"}</p>
                            <div className="text-[11px] text-muted-foreground">{relTime(r.createdAt)}</div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  {/* Xuất bản & số liệu */}
                  {(detail.publish.length > 0 || detail.metrics.length > 0) && (
                    <Card className="p-4 md:p-4 gap-3">
                      <h3 className="text-sm font-semibold">Xuất bản &amp; số liệu</h3>
                      {detail.publish.length > 0 && (
                        <div className="space-y-2">
                          {detail.publish.map((pu) => (
                            <div key={pu.platform} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5 text-xs">
                              <PlatformBadge platform={pu.platform} />
                              <StatusBadge status={pu.status} />
                              <span className="text-muted-foreground">
                                {pu.publishedAt ? `Đăng ${fmtDateTimeVN(pu.publishedAt)}` : `Kế hoạch ${fmtDateTimeVN(pu.plannedAt)}`}
                              </span>
                              {pu.canonicalUrl && (
                                <a
                                  href={pu.canonicalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] text-primary hover:underline max-w-[220px] truncate"
                                >
                                  canonical ↗
                                </a>
                              )}
                              {pu.note && <span className="w-full text-muted-foreground">{pu.note}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {metricPlatforms.map((pf) => {
                        const rows = detail.metrics.filter((m) => m.platform === pf)
                        return (
                          <div key={pf} className="space-y-2 rounded-lg border p-3">
                            <div className="flex items-center justify-between">
                              <PlatformBadge platform={pf} />
                              <span className="text-[11px] text-muted-foreground">{rows.length} điểm số liệu</span>
                            </div>
                            <MetricsChart platform={pf} rows={rows} />
                          </div>
                        )
                      })}
                      {detail.metrics.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <MetricStat icon={Eye} label="Lượt xem" value={totals.views} />
                          <MetricStat icon={BookOpen} label="Lượt đọc" value={totals.reads} />
                          <MetricStat icon={MessageCircle} label="Tương tác" value={totals.engagements} />
                          <MetricStat icon={Users} label="Người theo dõi" value={totals.followers} />
                        </div>
                      )}
                    </Card>
                  )}
                </div>
              </ScrollArea>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Màn chính ─────────────────────────────────────────────────────────────
export function LibraryScreen() {
  // bộ lọc
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [quick, setQuick] = useState<QuickId | null>("all")
  const [status, setStatus] = useState("all")
  const [platform, setPlatform] = useState("all")
  const [projectId, setProjectId] = useState("all")
  const [domain, setDomain] = useState("all")
  const [q, setQ] = useState("")
  const [qDebounced, setQDebounced] = useState("")

  // dữ liệu
  const [data, setData] = useState<LibraryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [projectOptions, setProjectOptions] = useState<{ id: string; code: string }[]>([])
  const [activeSlug, setActiveSlug] = useState<string | null>(null)

  // debounce ô tìm kiếm 400ms
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 400)
    return () => clearTimeout(t)
  }, [q])

  // danh sách dự án cho bộ lọc
  useEffect(() => {
    api<ProjectsResponse>("/api/projects")
      .then((r) => {
        setProjectOptions([...r.pending, ...r.active, ...r.archived].map((p) => ({ id: p.id, code: p.code })))
      })
      .catch(() => {
        // bộ lọc dự án bỏ trống khi lỗi — không chặn màn
      })
  }, [])

  const query = useMemo(() => {
    const p = new URLSearchParams()
    if (from) p.set("from", from)
    if (to) p.set("to", to)
    if (status !== "all") p.set("status", status)
    if (platform !== "all") p.set("platform", platform)
    if (projectId !== "all") p.set("project", projectId)
    if (domain !== "all") p.set("domain", domain)
    if (qDebounced) p.set("q", qDebounced)
    const s = p.toString()
    return s ? `?${s}` : ""
  }, [from, to, status, platform, projectId, domain, qDebounced])

  useEffect(() => {
    let cancelled = false
    // setters qua microtask — tránh setState đồng bộ trong effect (cascading render)
    Promise.resolve()
      .then(() => {
        if (!cancelled) setLoading(true)
      })
      .then(() => api<LibraryResponse>(`/api/library${query}`))
      .then((r) => {
        if (!cancelled) {
          setData(r)
          setError(null)
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [query, reloadKey])

  function applyQuick(id: QuickId) {
    const r = quickRange(id)
    setQuick(id)
    setFrom(r.from)
    setTo(r.to)
  }

  const articles = data?.articles ?? []

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-4">
      {/* ── Bộ lọc ── */}
      <Card className="p-4 md:p-4 gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lib-from" className="text-xs text-muted-foreground">Từ ngày</Label>
              <Input
                id="lib-from"
                type="date"
                className="w-[150px]"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value)
                  setQuick(null)
                }}
                aria-label="Lọc từ ngày"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lib-to" className="text-xs text-muted-foreground">Đến ngày</Label>
              <Input
                id="lib-to"
                type="date"
                className="w-[150px]"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value)
                  setQuick(null)
                }}
                aria-label="Lọc đến ngày"
              />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Khoảng thời gian nhanh">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => applyQuick(c.id)}
                  aria-pressed={quick === c.id}
                  className={cn(
                    "h-9 sm:h-8 rounded-md border px-3 text-xs font-medium transition-colors",
                    quick === c.id
                      ? "bg-linear-to-b from-[color-mix(in_oklab,var(--primary)_80%,white)] to-primary text-primary-foreground border-primary shadow-[inset_0_1px_0_0_oklch(1_0_0/0.4),0_2px_0_0_var(--primary-deep)]"
                      : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Trạng thái</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full" aria-label="Lọc theo trạng thái">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>{STATUS_LABELS[s] ?? s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Nền tảng</Label>
              <Select value={platform} onValueChange={setPlatform}>
                <SelectTrigger className="w-full" aria-label="Lọc theo nền tảng">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  <SelectItem value="medium">Medium (EN)</SelectItem>
                  <SelectItem value="blogger">Blogger (VN)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Dự án</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger className="w-full" aria-label="Lọc theo dự án">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {projectOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.code}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Khối</Label>
              <Select value={domain} onValueChange={setDomain}>
                <SelectTrigger className="w-full" aria-label="Lọc theo khối">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {DOMAIN_OPTIONS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-2 md:col-span-1">
              <Label htmlFor="lib-q" className="text-xs text-muted-foreground">Tìm kiếm</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
                <Input
                  id="lib-q"
                  className="pl-8"
                  placeholder="Tìm theo tiêu đề…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Tìm bài theo tiêu đề hoặc tóm tắt"
                />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* ── Danh sách ── */}
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Không tải được thư viện</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <Button variant="outline" className="h-9" onClick={() => setReloadKey((k) => k + 1)}>
              <RotateCcw className="size-4" />
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="grid md:grid-cols-2 gap-4" aria-label="Đang tải danh sách bài">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="p-4 gap-3">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-6 w-1/2 mt-2" />
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">{data?.total ?? 0}</span> bài
          </p>
          {articles.length === 0 ? (
            <Card className="p-10 gap-2 items-center text-center">
              <SearchX className="size-8 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">Không có bài trong khoảng lọc</p>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {articles.map((a) => (
                <Card
                  key={a.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Mở bài: ${a.title}`}
                  onClick={() => setActiveSlug(a.slug)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      setActiveSlug(a.slug)
                    }
                  }}
                  className="cursor-pointer p-4 md:p-4 gap-2 text-left hover:border-primary/40 hover:shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <h3 className="font-semibold leading-snug line-clamp-2">{a.title}</h3>
                  <p className="text-sm text-muted-foreground line-clamp-2">{a.summary ?? "—"}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <StatusBadge status={a.status} />
                    <TierBadge tier={a.tier} />
                    <LangBadge lang={a.lang} />
                    {a.platforms.map((p) => (
                      <PlatformBadge key={p} platform={p} />
                    ))}
                    {a.projectCode && <Badge variant="outline" className="font-mono text-[11px]">{a.projectCode}</Badge>}
                    {a.domain && <DomainBadge domain={a.domain} />}
                  </div>
                  <p className="text-xs text-muted-foreground pt-1">
                    {fmtNumber(a.wordCount)} từ · tạo {fmtDateVN(a.createdAt)}
                    {a.publishedAt ? ` · đăng ${fmtDateVN(a.publishedAt)}` : ""}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <ReaderDialog slug={activeSlug} onClose={() => setActiveSlug(null)} onSwitch={(s) => setActiveSlug(s)} />
    </div>
  )
}
