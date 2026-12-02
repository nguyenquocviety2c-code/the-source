"use client"
// MÀN: Lượt xem Blogger — module xem lượt xem khách đọc từ trang Blogger (TB yêu cầu 02/12).
// Số liệu lấy TRỰC TIẾP từ Blogger API v3 (pageViews) qua /api/blogger/analytics —
// không cần cấu hình thêm (dùng chung OAuth đã kết nối trong Cài đặt).
// Gồm: thẻ số nhanh (tổng/30 ngày/7 ngày/hôm nay) · biểu đồ theo ngày · 20 bài mới nhất.
import { useCallback, useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useAppStore } from "@/lib/store"
import { api } from "@/lib/api-client"
import { fmtDateTimeVN, fmtNumber, relTime } from "@/components/app/format"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  BarChart3,
  CalendarDays,
  ExternalLink,
  Eye,
  Globe,
  Info,
  KeyRound,
  LoaderCircle,
  Newspaper,
  RefreshCw,
  TriangleAlert,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { BloggerAnalyticsResponse } from "@/lib/types"

type IconType = React.ComponentType<{ className?: string }>

// Đọc màu chart token theo theme (recharts cần giá trị màu cụ thể) — như dashboard
function useChartToken(tokenName: string, fallback: string): string {
  const { resolvedTheme } = useTheme()
  const [color, setColor] = useState(fallback)
  useEffect(() => {
    let cancelled = false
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

function StatCard({ label, value, sub, icon: Icon }: { label: string; value: string; sub?: string; icon: IconType }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        </div>
        <p className="mt-1 text-xl font-bold tabular-nums tracking-tight">{value}</p>
        {sub && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}

// "2026-12-02" → "02/12" cho trục biểu đồ
function shortDate(iso: string): string {
  const [, m, d] = iso.split("-")
  return d && m ? `${d}/${m}` : iso
}

export function AnalyticsScreen() {
  const { setTab } = useAppStore()
  const [data, setData] = useState<BloggerAnalyticsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [range, setRange] = useState<7 | 30>(30)
  const chartColor = useChartToken("--chart-1", "#1a6f63")
  const mountedRef = useRef(true)

  const load = useCallback(async (force: boolean) => {
    if (force) setRefreshing(true)
    try {
      const res = await api<BloggerAnalyticsResponse>(`/api/blogger/analytics${force ? "?force=1" : ""}`)
      if (!mountedRef.current) return
      setData(res)
    } catch {
      // lỗi mạng nhẹ — giữ dữ liệu cũ, không văng màn
    } finally {
      if (mountedRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void load(false)
    // tự nạp lại mỗi 5 phút — server cache 10 phút nên request này gần như luôn từ cache
    const t = setInterval(() => void load(false), 5 * 60_000)
    return () => {
      mountedRef.current = false
      clearInterval(t)
    }
  }, [load])

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto w-full space-y-4" aria-busy="true" aria-label="Đang tải lượt xem Blogger">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }

  // Chưa kết nối Google Blogger → dẫn TB sang wizard Cài đặt
  if (!data?.connected) {
    return (
      <div className="max-w-2xl mx-auto w-full">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="size-5 text-primary" aria-hidden /> Chưa kết nối Google Blogger
            </CardTitle>
            <CardDescription>
              Module này đọc thống kê lượt xem khách của trang Blogger bằng tài khoản Google đã kết nối. Hãy mở Cài
              đặt và hoàn tất wizard “Kết nối Google”.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data?.error && (
              <p className="mb-3 text-sm text-muted-foreground" role="note">
                {data.error}
              </p>
            )}
            <Button onClick={() => setTab("settings")}>
              <Globe className="size-4" aria-hidden /> Mở Cài đặt để kết nối
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const series = range === 30 ? (data.series30d.length > 0 ? data.series30d : data.series7d) : data.series7d
  const blog = data.blog

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4">
      {/* ── Header blog + làm mới ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Số liệu từ thống kê Blogger{blog ? ` · ${blog.name}` : ""} · cập nhật {fmtDateTimeVN(data.fetchedAt)}
          {data.cached ? " (bản ghi cache — bấm Làm mới để lấy số mới)" : ""}
        </p>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void load(true)} disabled={refreshing}>
          {refreshing ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
          {refreshing ? "Đang làm mới…" : "Làm mới"}
        </Button>
      </div>

      {data.error && !data.needsApiKey && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert className="size-4" aria-hidden />
          <AlertTitle>Một phần số liệu chưa lấy được</AlertTitle>
          <AlertDescription className="break-words">{data.error}</AlertDescription>
        </Alert>
      )}

      {/* Google siết endpoint pageViews (02/12): chỉ nhận API KEY, token OAuth bị 403 →
          thiếu key vẫn xem meta + bài mới, thẻ số/biểu đồ hiện hướng dẫn chèn key */}
      {data.needsApiKey && (
        <Alert role="note">
          <KeyRound className="size-4" aria-hidden />
          <AlertTitle>Cần GOOGLE_API_KEY để đọc lượt xem — Google mới chỉ nhận API key cho thống kê này</AlertTitle>
          <AlertDescription className="space-y-2 text-[13px] leading-relaxed">
            <p>Thẻ số và biểu đồ sẽ hiện số liệu sau khi chèn key (khoảng 2 phút làm theo 4 bước):</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Google Cloud Console → <em>APIs &amp; Services</em> → <em>Credentials</em> → “Create credentials” → <strong>API key</strong> (cùng project với OAuth client hiện tại)</li>
              <li>Đảm bảo <em>Blogger API</em> đã bật trong project đó (project OAuth hiện tại đã bật sẵn)</li>
              <li>Thêm dòng <code className="rounded bg-muted px-1 py-0.5 text-[12px]">GOOGLE_API_KEY=&lt;key&gt;</code> vào file <code className="rounded bg-muted px-1 py-0.5 text-[12px]">.env</code> của app</li>
              <li>Bấm nút <strong>“Làm mới”</strong> phía trên</li>
            </ol>
          </AlertDescription>
        </Alert>
      )}

      {/* ── 1. Thẻ số nhanh ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <StatCard
          label="Tổng mọi thời gian"
          value={fmtNumber(data.totals.allTime)}
          sub={blog?.postsCount != null ? `${fmtNumber(blog.postsCount)} bài đã đăng` : undefined}
          icon={Eye}
        />
        <StatCard label="30 ngày qua" value={fmtNumber(data.totals.last30d)} sub="lượt xem khách" icon={CalendarDays} />
        <StatCard label="7 ngày qua" value={fmtNumber(data.totals.last7d)} sub="lượt xem khách" icon={BarChart3} />
        <StatCard
          label="Hôm nay"
          value={fmtNumber(data.totals.today)}
          sub={`Hôm qua: ${fmtNumber(data.totals.yesterday)}`}
          icon={Newspaper}
        />
      </div>

      {/* ── 2. Biểu đồ lượt xem theo ngày ───────────────────────────────── */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="size-4 text-primary" aria-hidden /> Lượt xem theo ngày
              </CardTitle>
              <CardDescription>Số lượt xem khách mỗi ngày — nguồn thống kê Blogger</CardDescription>
            </div>
            <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-0.5" role="group" aria-label="Chọn khung thời gian">
              {([7, 30] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  aria-pressed={range === r}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                    range === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {r} ngày
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {series.length > 0 ? (
            <div className="h-64 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -14 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={shortDate}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    minTickGap={18}
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} width={44} />
                  <ChartTooltip
                    cursor={{ fill: "color-mix(in oklab, var(--primary) 8%, transparent)" }}
                    formatter={(value) => [`${fmtNumber(Number(value))} lượt xem`, null]}
                    labelFormatter={(label) => `Ngày ${shortDate(String(label))}`}
                  />
                  <Bar dataKey="count" fill={chartColor} radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Info className="size-4 shrink-0" aria-hidden />
              {data.needsApiKey
                ? "Chèn GOOGLE_API_KEY theo hướng dẫn ở trên — biểu đồ lượt xem theo ngày sẽ hiện tại đây."
                : "Blogger chưa trả dữ liệu theo ngày — kiểm tra lại sau khi blog có lượt truy cập."}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── 3. 20 bài mới nhất trên Blogger ─────────────────────────────── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <Newspaper className="size-4 text-primary" aria-hidden /> Bài mới nhất trên Blogger
          </CardTitle>
          <CardDescription>
            20 bài đăng gần đây{blog ? ` trên ${blog.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}` : ""} — bấm
            tiêu đề để mở bài trực tiếp
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {data.posts.length > 0 ? (
            <ul className="max-h-96 space-y-1 overflow-y-auto thin-scroll pr-1" aria-label="Danh sách bài mới trên Blogger">
              {data.posts.map((p) => (
                <li key={p.id}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 transition-colors hover:border-border hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium leading-snug">{p.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {p.published ? relTime(p.published) : "—"}
                        {p.localSlug ? " · có trong Thư viện" : ""}
                      </p>
                      {p.labels.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {p.labels.map((l) => (
                            <Badge key={l} variant="outline" className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground">
                              {l}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Chưa đọc được danh sách bài từ Blogger.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
