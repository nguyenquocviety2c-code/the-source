"use client"
// MÀN: Thư viện ⭐ (BB 9.2) — lọc từ ngày–đến ngày + chip nhanh · trình đọc serif · chú thích nguồn bấm ra DOI
// 28/11/2026: trình đọc tách sang components/app/reader-dialog (tái dùng ở màn Dự án — giá sách);
// phân trang 10 bài/trang theo chỉ thị TB: dưới 10 hiện hết, trên 10 thì chuyển trang.
import { useEffect, useMemo, useState } from "react"
import { RotateCcw, Search, SearchX } from "lucide-react"
import { api } from "@/lib/api-client"
import { STATUS_LABELS } from "@/lib/labels"
import { DomainBadge, LangBadge, PlatformBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtDateInputVN, fmtDateVN, fmtNumber } from "@/components/app/format"
import { ReaderDialog } from "@/components/app/reader-dialog"
import { Pager, usePager } from "@/components/app/pager"
import { DateRangePicker } from "@/components/app/date-range-picker"
import type { LibraryResponse, ProjectsResponse } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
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
  // phân trang 10 bài/trang — đổi bộ lọc (query) thì về trang 1
  const pager = usePager(articles.length, query)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-4">
      {/* ── Bộ lọc ── */}
      <Card className="p-4 md:p-4 gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Khoảng thời gian</Label>
              <DateRangePicker
                from={from}
                to={to}
                onChange={({ from: f, to: t }) => {
                  setFrom(f)
                  setTo(t)
                  setQuick(null)
                }}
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
                  <SelectItem value="medium">Medium — bản EN</SelectItem>
                  <SelectItem value="blogger">Blogger — bản VI</SelectItem>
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
            <>
              <div className="grid md:grid-cols-2 gap-4">
                {articles.slice(pager.start, pager.end).map((a) => (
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
              <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
            </>
          )}
        </div>
      )}

      <ReaderDialog slug={activeSlug} onClose={() => setActiveSlug(null)} onSwitch={(s) => setActiveSlug(s)} />
    </div>
  )
}
