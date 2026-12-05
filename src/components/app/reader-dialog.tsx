"use client"
// TRÌNH ĐỌC BÀI TRONG DIALOG — tách từ màn Thư viện (28/11/2026) để tái dùng ở
// màn Dự án (giá sách): bấm chương sách → mở bài đọc như Thư viện.
import { useEffect, useMemo, useState } from "react"
import { BookOpen, CheckCircle2, ExternalLink, Eye, FileText, Languages, MessageCircle, Users, XCircle } from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { api } from "@/lib/api-client"
import { DomainBadge, LangBadge, PlatformBadge, ScoreBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtDateVN, fmtDateTimeVN, fmtNumber, relTime } from "@/components/app/format"
import { Reader } from "@/components/app/reader"
import type { ArticleDetail } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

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
export function ReaderDialog({ slug, onClose, onSwitch }: { slug: string | null; onClose: () => void; onSwitch: (slug: string) => void }) {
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
