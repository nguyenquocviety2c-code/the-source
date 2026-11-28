"use client"
// MÀN: Lịch đăng (gọn) (BB 9.2) — bảng theo nền tảng: kế hoạch/đã đăng, canonical, chỉnh giờ đăng
import { useCallback, useEffect, useState } from "react"
import { Check, Clock, FlaskConical, Globe, Megaphone, RotateCcw, X } from "lucide-react"
import { api, apiPatch } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { LangBadge, PlatformBadge, StatusBadge } from "@/components/app/badges"
import { Pager, usePager } from "@/components/app/pager"
import { fmtDateTimeVN } from "@/components/app/format"
import type { ScheduleItem, ScheduleResponse } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

// ── Giờ VN (+07:00) ↔ input datetime-local ────────────────────────────────
function isoToInputVN(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00"
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`
}

function inputVNToIso(v: string): string {
  return new Date(`${v}:00+07:00`).toISOString()
}

function LiveChip({ label, live }: { label: string; live: boolean }) {
  return (
    <Badge
      variant="outline"
      className={live ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "text-muted-foreground"}
    >
      {label} live: {live ? "✓" : "✗"}
    </Badge>
  )
}

function StatChip({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-lg border p-3 space-y-0.5">
      <div className={cn("text-lg font-bold tabular-nums leading-none", tone)}>{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  )
}

// ── Bảng lịch một nền tảng ────────────────────────────────────────────────
function PlatformTable({
  icon: Icon,
  platform,
  items,
  editingId,
  editValue,
  saving,
  resetKey,
  onStartEdit,
  onChangeEdit,
  onCancelEdit,
  onSave,
}: {
  icon: React.ComponentType<{ className?: string }>
  platform: string
  items: ScheduleItem[]
  editingId: string | null
  editValue: string
  saving: boolean
  resetKey?: number
  onStartEdit: (item: ScheduleItem) => void
  onChangeEdit: (v: string) => void
  onCancelEdit: () => void
  onSave: () => void
}) {
  const sorted = items
    .filter((i) => i.platform === platform)
    .slice()
    .sort((a, b) => a.plannedAt.localeCompare(b.plannedAt))

  // Phân trang 10 dòng/trang (chỉ thị TB 28/11/2026) — nạp lại dữ liệu thì về trang 1
  const pager = usePager(sorted.length, resetKey)

  return (
    <Card className="p-4 md:p-4 gap-4">
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-primary" aria-hidden />
        <PlatformBadge platform={platform} />
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">{sorted.length} dòng</span>
      </div>
      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">Chưa có dòng lịch nào trên nền tảng này.</p>
      ) : (
        <>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs text-muted-foreground">Bài</TableHead>
              <TableHead className="text-xs text-muted-foreground">Thời điểm đăng</TableHead>
              <TableHead className="text-xs text-muted-foreground">Trạng thái</TableHead>
              <TableHead className="text-xs text-muted-foreground">Canonical</TableHead>
              <TableHead className="text-xs text-muted-foreground">Ghi chú</TableHead>
              <TableHead className="text-xs text-muted-foreground w-[100px]">Hành động</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.slice(pager.start, pager.end).map((item) => (
              <TableRow key={item.id} className={item.status === "blocked" ? "bg-destructive/5" : undefined}>
                <TableCell className="max-w-[260px] whitespace-normal">
                  <div className="text-sm font-medium line-clamp-1">{item.articleTitle}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    {item.projectCode && (
                      <Badge variant="outline" className="font-mono text-[10px]">{item.projectCode}</Badge>
                    )}
                    <LangBadge lang={item.lang} className="text-[10px]" />
                  </div>
                </TableCell>
                <TableCell>
                  {editingId === item.id ? (
                    <Input
                      type="datetime-local"
                      value={editValue}
                      onChange={(e) => onChangeEdit(e.target.value)}
                      className="w-[185px]"
                      aria-label="Giờ đăng mới (giờ Việt Nam)"
                      disabled={saving}
                    />
                  ) : (
                    <span className="text-xs tabular-nums">
                      {fmtDateTimeVN(item.publishedAt ?? item.plannedAt)}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <StatusBadge status={item.status} />
                </TableCell>
                <TableCell>
                  {item.canonicalUrl ? (
                    <a
                      href={item.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] text-primary hover:underline block max-w-[160px] truncate"
                      title={item.canonicalUrl}
                      aria-label="Mở liên kết canonical"
                    >
                      canonical ↗
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="max-w-[200px] whitespace-normal">
                  <span
                    className={cn(
                      "text-xs line-clamp-2",
                      item.status === "blocked" ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {item.note ?? "—"}
                  </span>
                </TableCell>
                <TableCell>
                  {item.status === "planned" &&
                    (editingId === item.id ? (
                      <div className="flex items-center gap-1">
                        <Button size="icon" className="size-9" onClick={onSave} disabled={saving} aria-label="Lưu giờ đăng">
                          <Check className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-9"
                          onClick={onCancelEdit}
                          disabled={saving}
                          aria-label="Huỷ chỉnh giờ đăng"
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-9"
                        onClick={() => onStartEdit(item)}
                        aria-label={`Chỉnh giờ đăng: ${item.articleTitle}`}
                      >
                        <Clock className="size-4" />
                      </Button>
                    ))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
        </>
      )}
    </Card>
  )
}

// ── Màn chính ─────────────────────────────────────────────────────────────
export function ScheduleScreen() {
  const { toast } = useToast()
  const [data, setData] = useState<ScheduleResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api<ScheduleResponse>("/api/schedule")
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
  }, [reloadKey])

  const items = data?.items ?? []

  const startEdit = useCallback((item: ScheduleItem) => {
    setEditingId(item.id)
    setEditValue(isoToInputVN(item.plannedAt))
  }, [])

  const saveEdit = useCallback(async () => {
    if (!editingId || !editValue) return
    setSaving(true)
    try {
      const iso = inputVNToIso(editValue)
      await apiPatch("/api/schedule", { id: editingId, plannedAt: iso })
      toast({ title: "Đã đổi giờ đăng", description: fmtDateTimeVN(iso) })
      setEditingId(null)
      setReloadKey((k) => k + 1)
    } catch (e) {
      toast({
        title: "Không đổi được giờ đăng",
        description: (e as Error).message,
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }, [editingId, editValue, toast])

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Không tải được lịch đăng</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex min-h-9 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent transition-colors"
            >
              <RotateCcw className="size-4" aria-hidden /> Thử lại
            </button>
          </AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="space-y-4" aria-label="Đang tải lịch đăng">
          <Skeleton className="h-16 w-full rounded-lg" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : data && (
        <>
          {/* ── Dry-run banner ── */}
          {data.dryRun && (
            <Alert>
              <FlaskConical className="size-4" aria-hidden />
              <AlertTitle>Chế độ DRY-RUN đang BẬT</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>Đăng thật khi TB cấp MEDIUM_TOKEN/GOOGLE_* và bật PUBLISH_DRY_RUN=0 (BB 23.4).</p>
                <div className="flex flex-wrap gap-2">
                  <LiveChip label="Medium" live={data.liveReady.medium} />
                  <LiveChip label="Blogger" live={data.liveReady.blogger} />
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* ── Thống kê nhỏ ── */}
          <div className="grid grid-cols-3 gap-3">
            <StatChip value={data.counts.planned} label="Kế hoạch" tone="text-primary" />
            <StatChip value={data.counts.published} label="Đã đăng" tone="text-chart-2" />
            <StatChip value={data.counts.blocked} label="Bị chặn" tone="text-destructive" />
          </div>

          {/* ── Bảng theo nền tảng ── */}
          <PlatformTable
            icon={Megaphone}
            platform="medium"
            items={items}
            editingId={editingId}
            editValue={editValue}
            saving={saving}
            resetKey={reloadKey}
            onStartEdit={startEdit}
            onChangeEdit={setEditValue}
            onCancelEdit={() => setEditingId(null)}
            onSave={saveEdit}
          />
          <PlatformTable
            icon={Globe}
            platform="blogger"
            items={items}
            editingId={editingId}
            editValue={editValue}
            saving={saving}
            resetKey={reloadKey}
            onStartEdit={startEdit}
            onChangeEdit={setEditValue}
            onCancelEdit={() => setEditingId(null)}
            onSave={saveEdit}
          />
        </>
      )}
    </div>
  )
}
