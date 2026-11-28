"use client"
// MÀN: Ý tưởng (module mới 16/11/2026) — ngân hàng câu hỏi mở nghiên cứu tiếp theo.
// Nguồn: pipeline trích xuất sau mỗi bài (origin "article"), TB thêm tay ("tb"),
// kế hoạch series ("series"). Câu hỏi mở KHÔNG còn nằm cuối bài viết.
// Vòng đời: Mới → Đang khai thác → Đã thành đề tài (sinh charter vào hàng chờ
// CỔNG 1 — TB duyệt charter ở đó) hoặc gác lại.
// 22/11/2026 — PHÂN LOẠI LĨNH VỰC CỤ THỂ (field): mỗi ý tưởng mang 1 nhãn lĩnh
// vực tinh (Retrieval & RAG, Đồ thị tri thức, thị trường lao động…), pipeline tự
// gắn bằng heuristic khi trích xuất; TB lọc theo lĩnh vực + đổi tay mọi lúc.
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Lightbulb,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { api, apiDelete, apiPatch, apiPost } from "@/lib/api-client"
import { useAppStore } from "@/lib/store"
import { useToast } from "@/hooks/use-toast"
import {
  DOMAIN_LABELS,
  IDEA_ORIGIN_LABELS,
  IDEA_STATUSES,
  IDEA_STATUS_LABELS,
  type IdeaStatus,
} from "@/lib/labels"
import {
  IDEA_FIELD_AUTO,
  IDEA_FIELD_HINTS,
  IDEA_FIELD_KEYS,
  IDEA_FIELD_LABELS,
  classifyIdeaField,
  isIdeaField,
  type IdeaField,
} from "@/lib/idea-field"
import { DomainBadge } from "@/components/app/badges"
import { Pager, usePager } from "@/components/app/pager"
import { relTime } from "@/components/app/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

type IdeaCard = {
  id: string
  question: string
  context: string | null
  domain: string
  field: string
  status: string
  origin: string
  tags: string[]
  articleId: string | null
  articleTitle: string | null
  projectCode: string | null
  convertedCode: string | null
  convertedStatus: string | null
  createdAt: string
}

type IdeasResponse = {
  ideas: IdeaCard[]
  counts: Record<string, number>
  fieldCounts: Record<string, number>
  domains: string[]
}

const STATUS_STYLES: Record<IdeaStatus, string> = {
  new: "bg-chart-2/10 text-chart-2 border-chart-2/30",
  exploring: "bg-chart-4/10 text-chart-4 border-chart-4/30",
  converted: "bg-chart-5/10 text-chart-5 border-chart-5/30",
  dismissed: "bg-muted text-muted-foreground border-border",
}

function IdeaStatusBadge({ status }: { status: string }) {
  const s = (IDEA_STATUSES as readonly string[]).includes(status) ? (status as IdeaStatus) : "new"
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", STATUS_STYLES[s])}>
      {IDEA_STATUS_LABELS[s]}
    </span>
  )
}

// Nhãn trạng thái đề tài được tạo từ ý tưởng — chip bấm được: chờ duyệt thì nhảy
// sang Hàng chờ (Cổng 1), đã chạy thì sang Dự án
function convertedStatusLabel(status: string | null): string {
  switch (status) {
    case "pending_gate1":
      return "chờ duyệt Cổng 1"
    case "active":
      return "đang chạy"
    case "in_review":
      return "đang duyệt bài"
    case "delivered":
      return "hoàn tất"
    case "paused":
      return "tạm dừng"
    case "rejected":
      return "bị từ chối"
    default:
      return "đã lưu trữ"
  }
}

function ConvertedChip({ code, status }: { code: string; status: string | null }) {
  const setTab = useAppStore((s) => s.setTab)
  const waiting = status === "pending_gate1" || status === "paused"
  return (
    <button
      type="button"
      onClick={() => setTab(waiting ? "queue" : "projects")}
      title={waiting ? "Mở Hàng chờ duyệt để xem charter" : "Mở màn Dự án để xem tiến độ"}
      className="inline-flex w-fit items-center gap-1 rounded-full border border-chart-5/30 bg-chart-5/10 px-2 py-0.5 text-[10px] font-semibold text-chart-5 transition-colors hover:bg-chart-5/20"
    >
      <ClipboardCheck className="size-3 shrink-0" aria-hidden />
      Đề tài {code} · {convertedStatusLabel(status)}
    </button>
  )
}

// Badge lĩnh vực cụ thể — bấm để LỌC danh sách theo lĩnh vực đó
function FieldBadge({ field, onPick }: { field: string; onPick: (f: string) => void }) {
  const label = isIdeaField(field) ? IDEA_FIELD_LABELS[field] : "Khác"
  return (
    <button
      type="button"
      onClick={() => onPick(field)}
      title={`Lọc theo lĩnh vực: ${label}`}
      className="inline-flex items-center gap-1 rounded-full border border-chart-3/40 bg-chart-3/10 px-2 py-0.5 text-[10px] font-semibold text-chart-4 transition-colors hover:bg-chart-3/20"
    >
      <Layers className="size-3 shrink-0" aria-hidden />
      {label}
    </button>
  )
}

function Empty({ hasFilter }: { hasFilter: boolean }) {
  return (
    <Card className="p-10 gap-2 items-center text-center">
      <Lightbulb className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-sm text-muted-foreground">
        {hasFilter
          ? "Không có ý tưởng khớp bộ lọc — thử bỏ lọc."
          : "Chưa có ý tưởng nào — pipeline sẽ tự trích sau mỗi bài viết, hoặc thêm tay bên phải."}
      </p>
    </Card>
  )
}

export function IdeasScreen() {
  const { toast } = useToast()
  const [data, setData] = useState<IdeasResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<"all" | IdeaStatus>("all")
  const [domain, setDomain] = useState<string>("all")
  const [field, setField] = useState<string>("all")
  const [q, setQ] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({
    question: "",
    context: "",
    domain: "formal",
    field: IDEA_FIELD_AUTO as string,
    tags: "",
  })
  const [addBusy, setAddBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState<IdeaCard | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await api<IdeasResponse>("/api/ideas"))
    } catch (e) {
      toast({ title: "Không tải được module Ý tưởng", description: (e as Error).message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const list = data?.ideas ?? []
    const needle = q.trim().toLowerCase()
    return list.filter(
      (i) =>
        (status === "all" || i.status === status) &&
        (domain === "all" || i.domain === domain) &&
        (field === "all" || i.field === field) &&
        (!needle ||
          i.question.toLowerCase().includes(needle) ||
          (i.context ?? "").toLowerCase().includes(needle) ||
          i.tags.some((t) => t.includes(needle))),
    )
  }, [data, status, domain, field, q])

  // Phân trang 10 mục/trang (chỉ thị TB 28/11/2026) — đổi bộ lọc thì về trang 1
  const filterKey = `${status}~${domain}~${field}~${q.trim()}`
  const pager = usePager(filtered.length, filterKey)

  const counts = data?.counts ?? {}
  const fieldCounts = data?.fieldCounts ?? {}
  const hasFilter = status !== "all" || domain !== "all" || field !== "all" || q.trim() !== ""

  // lĩnh vực có ý tưởng mới đứng trước, sau đó theo thứ tự chuẩn; "Khác" cuối
  const fieldOptions = useMemo(() => {
    const used = IDEA_FIELD_KEYS.filter((f) => (fieldCounts[f] ?? 0) > 0)
    const rest = IDEA_FIELD_KEYS.filter((f) => (fieldCounts[f] ?? 0) === 0)
    return [...used, ...rest]
  }, [fieldCounts])

  // preview phân loại heuristic ngay khi TB gõ câu hỏi (chế độ "Tự động")
  const autoFieldPreview = useMemo(
    () =>
      classifyIdeaField({
        question: addForm.question,
        context: addForm.context,
        tags: addForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    [addForm.question, addForm.context, addForm.tags],
  )

  async function updateStatus(id: string, next: IdeaStatus) {
    setBusyId(id)
    try {
      const res = await apiPatch<{ ok: boolean; projectCode?: string | null; reused?: boolean }>("/api/ideas", {
        id,
        status: next,
      })
      if (next === "converted" && res?.projectCode) {
        toast({
          title: "Đã thành đề tài",
          description: res.reused
            ? `Gắn lại charter ${res.projectCode} — trạng thái đề tài giữ nguyên.`
            : `Charter ${res.projectCode} đã vào hàng chờ Cổng 1 — duyệt ở Hàng chờ để đề tài chạy.`,
        })
      } else {
        toast({ title: "Đã cập nhật ý tưởng", description: `Trạng thái: ${IDEA_STATUS_LABELS[next]}` })
      }
      await load()
    } catch (e) {
      toast({ title: "Cập nhật thất bại", description: (e as Error).message, variant: "destructive" })
    } finally {
      setBusyId(null)
    }
  }

  // Đổi phân loại lĩnh vực cụ thể tay (menu trên card)
  async function changeField(id: string, next: string) {
    setBusyId(id)
    try {
      await apiPatch("/api/ideas", { id, field: next })
      toast({ title: "Đã đổi phân loại", description: `Lĩnh vực: ${IDEA_FIELD_LABELS[next as IdeaField] ?? next}` })
      await load()
    } catch (e) {
      toast({ title: "Đổi phân loại thất bại", description: (e as Error).message, variant: "destructive" })
    } finally {
      setBusyId(null)
    }
  }

  async function removeIdea(id: string) {
    setBusyId(id)
    try {
      await apiDelete(`/api/ideas?id=${id}`)
      toast({ title: "Đã xoá ý tưởng" })
      setConfirmDel(null)
      await load()
    } catch (e) {
      toast({ title: "Xoá thất bại", description: (e as Error).message, variant: "destructive" })
    } finally {
      setBusyId(null)
    }
  }

  async function addIdea() {
    if (addForm.question.trim().length < 15) {
      toast({ title: "Câu hỏi quá ngắn", description: "Ít nhất 15 ký tự.", variant: "destructive" })
      return
    }
    setAddBusy(true)
    try {
      const res = await apiPost<{ id: string; field: string }>("/api/ideas", {
        question: addForm.question.trim(),
        context: addForm.context.trim(),
        domain: addForm.domain,
        field: addForm.field,
        tags: addForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 3),
      })
      toast({
        title: "Đã thêm ý tưởng mới",
        description: `Phân loại: ${isIdeaField(res?.field) ? IDEA_FIELD_LABELS[res.field as IdeaField] : "Khác"} — đổi tay trong card bất cứ lúc nào.`,
      })
      setAddOpen(false)
      setAddForm({ question: "", context: "", domain: "formal", field: IDEA_FIELD_AUTO, tags: "" })
      await load()
    } catch (e) {
      toast({ title: "Thêm thất bại", description: (e as Error).message, variant: "destructive" })
    } finally {
      setAddBusy(false)
    }
  }

  const domainKeys = ["formal", "life", "social", "applied"]

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* ── Đầu trang: mục tiêu module + vòng đời + nút thêm ── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight flex items-center gap-1.5">
            <Sparkles className="size-4 text-primary" aria-hidden />
            Ngân hàng đề tài nghiên cứu
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Câu hỏi mở của mọi bài viết đổ về đây — không còn nằm cuối bài. Luôn có sẵn mỏ đề tài cho charter mới.
          </p>
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => setAddOpen(true)}>
          <Plus className="size-3.5" aria-hidden />
          Thêm ý tưởng
        </Button>
      </div>

      {/* ── Sơ đồ vòng đời — làm rõ "Đã thành đề tài" dẫn ĐẾN Cổng 1 ── */}
      <div className="rounded-lg border border-dashed bg-muted/30 px-3 py-2 overflow-x-auto thin-scroll">
        <div className="flex min-w-max items-center gap-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/70">Vòng đời:</span>
          {["Mới", "Đang khai thác", "Đã thành đề tài"].map((s, i) => (
            <span key={s} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden>→</span>}
              <span className="rounded bg-background border px-1.5 py-0.5 font-medium">{s}</span>
            </span>
          ))}
          <span aria-hidden>→</span>
          <span className="rounded bg-primary/10 border border-primary/30 px-1.5 py-0.5 font-semibold text-primary">
            sinh charter — vào hàng chờ Cổng 1
          </span>
          <span aria-hidden>→</span>
          <span>TB duyệt Cổng 1</span>
          <span aria-hidden>→</span>
          <span>đề tài chạy</span>
          <span aria-hidden>→</span>
          <span>bài lên Cổng 2</span>
          <span aria-hidden>→</span>
          <span>đăng Blogger</span>
        </div>
      </div>

      {/* ── Bộ đếm theo trạng thái (bộ lọc luôn thấy) ── */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(["all", ...IDEA_STATUSES] as const).map((s) => {
          const active = status === s
          const n = counts[s] ?? 0
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              aria-pressed={active}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent/60",
                active ? "border-primary bg-primary text-primary-foreground hover:bg-primary" : "bg-background",
              )}
            >
              {s === "all" ? "Tất cả" : IDEA_STATUS_LABELS[s]}
              <span className={cn("ml-1.5 tabular-nums", active ? "opacity-80" : "text-muted-foreground")}>{n}</span>
            </button>
          )
        })}
      </div>

      {/* ── Tìm kiếm + lọc lĩnh vực cụ thể + ngành ── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm trong câu hỏi, bối cảnh, nhãn…"
            className="h-9 pl-8 text-sm"
            aria-label="Tìm kiếm ý tưởng"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <Select value={field} onValueChange={setField}>
              <SelectTrigger className="h-9 w-[210px] text-xs" aria-label="Lọc lĩnh vực cụ thể">
                <SelectValue placeholder="Lĩnh vực cụ thể" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  Mọi lĩnh vực ({counts.all ?? 0})
                </SelectItem>
                {fieldOptions.map((f) => (
                  <SelectItem key={f} value={f} className="text-xs">
                    {IDEA_FIELD_LABELS[f]} ({fieldCounts[f] ?? 0})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Select value={domain} onValueChange={setDomain}>
            <SelectTrigger className="h-9 w-[130px] text-xs" aria-label="Lọc ngành khoa học">
              <SelectValue placeholder="Ngành" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Mọi ngành
              </SelectItem>
              {domainKeys.map((d) => (
                <SelectItem key={d} value={d} className="text-xs">
                  {DOMAIN_LABELS[d] ?? d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ── Danh sách ý tưởng ── */}
      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Đang tải danh sách ý tưởng">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Empty hasFilter={hasFilter} />
      ) : (
        <>
          <ul className="space-y-2.5" aria-label="Danh sách ý tưởng nghiên cứu">
          {filtered.slice(pager.start, pager.end).map((i) => (
            <li key={i.id}>
              <Card className="gap-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-snug">{i.question}</p>
                  <IdeaStatusBadge status={i.status} />
                </div>
                {i.context && <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">{i.context}</p>}
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Lĩnh vực cụ thể + menu đổi tay (22/11/2026) */}
                  <div className="flex items-center">
                    <FieldBadge field={i.field} onPick={(f) => setField(f)} />
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        className="ml-0.5 inline-flex size-5 items-center justify-center rounded text-chart-4/70 transition-colors hover:bg-chart-3/20 hover:text-chart-4 focus-visible:outline-2 focus-visible:outline-ring"
                        aria-label={`Đổi phân loại: ${i.question.slice(0, 50)}`}
                        disabled={busyId === i.id}
                      >
                        {busyId === i.id ? (
                          <Loader2 className="size-3 animate-spin" aria-hidden />
                        ) : (
                          <ChevronDown className="size-3" aria-hidden />
                        )}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto thin-scroll">
                        <DropdownMenuLabel>Đổi lĩnh vực cụ thể</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {IDEA_FIELD_KEYS.map((f) => (
                          <DropdownMenuItem
                            key={f}
                            onClick={() => f !== i.field && void changeField(i.id, f)}
                            title={IDEA_FIELD_HINTS[f]}
                            className={cn("text-xs", f === i.field && "font-semibold text-primary")}
                          >
                            {IDEA_FIELD_LABELS[f]}
                            <span className="ml-auto text-[10px] text-muted-foreground">{fieldCounts[f] ?? 0}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <DomainBadge domain={i.domain} />
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {IDEA_ORIGIN_LABELS[i.origin] ?? i.origin}
                  </span>
                  {i.tags.map((t) => (
                    <span key={t} className="rounded-full bg-primary/5 border border-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
                      #{t}
                    </span>
                  ))}
                </div>
                {i.convertedCode && <ConvertedChip code={i.convertedCode} status={i.convertedStatus} />}
                {(i.articleTitle || i.projectCode) && (
                  <p className="text-[11px] text-muted-foreground/80 truncate">
                    {i.projectCode ? `Đề tài ${i.projectCode}` : "Bài"}: {i.articleTitle ?? "—"} · {relTime(i.createdAt)}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {i.status === "new" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 px-2.5 text-xs"
                        disabled={busyId === i.id}
                        onClick={() => void updateStatus(i.id, "exploring")}
                      >
                        {busyId === i.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Search className="size-3.5" aria-hidden />}
                        Bắt đầu khai thác
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 px-2.5 text-xs"
                        disabled={busyId === i.id}
                        onClick={() => void updateStatus(i.id, "converted")}
                      >
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        Đã thành đề tài
                      </Button>
                    </>
                  )}
                  {i.status === "exploring" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2.5 text-xs"
                      disabled={busyId === i.id}
                      onClick={() => void updateStatus(i.id, "converted")}
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Đã thành đề tài
                    </Button>
                  )}
                  {(i.status === "new" || i.status === "exploring") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1 px-2.5 text-xs text-muted-foreground"
                      disabled={busyId === i.id}
                      onClick={() => void updateStatus(i.id, "dismissed")}
                    >
                      <X className="size-3.5" aria-hidden />
                      Gác lại
                    </Button>
                  )}
                  {i.status === "dismissed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2.5 text-xs"
                      disabled={busyId === i.id}
                      onClick={() => void updateStatus(i.id, "new")}
                    >
                      <ArrowRightLeft className="size-3.5" aria-hidden />
                      Khôi phục
                    </Button>
                  )}
                  {i.status === "converted" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1 px-2.5 text-xs text-muted-foreground"
                      disabled={busyId === i.id}
                      onClick={() => void updateStatus(i.id, "exploring")}
                    >
                      <ArrowRightLeft className="size-3.5" aria-hidden />
                      Mở lại
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto h-7 gap-1 px-2.5 text-xs text-destructive/80 hover:text-destructive"
                    disabled={busyId === i.id}
                    aria-label={`Xoá ý tưởng: ${i.question.slice(0, 60)}`}
                    onClick={() => setConfirmDel(i)}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Xoá
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
          <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
        </>
      )}

      {/* ── Dialog thêm ý tưởng tay ── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="text-left">
            <DialogTitle>Thêm ý tưởng nghiên cứu</DialogTitle>
            <DialogDescription>
              Câu hỏi mở kiểm chứng được — hỏi vì sao / cơ chế nào / điều gì xảy ra nếu, không hỏi yes/no.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="idea-q">Câu hỏi nghiên cứu *</Label>
              <Textarea
                id="idea-q"
                value={addForm.question}
                onChange={(e) => setAddForm((f) => ({ ...f, question: e.target.value }))}
                placeholder="Ví dụ: RRF có giữ được thứ tự nguồn khi lexical hit giảm nửa ở kho 10 nghìn nguồn không?"
                rows={3}
                className="text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="idea-ctx">Vì sao đáng khai thác</Label>
              <Textarea
                id="idea-ctx"
                value={addForm.context}
                onChange={(e) => setAddForm((f) => ({ ...f, context: e.target.value }))}
                placeholder="1–2 câu bối cảnh — liên kết bài nào / tín hiệu nào gợi ý hướng này."
                rows={2}
                className="text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="idea-domain">Ngành khoa học</Label>
                <select
                  id="idea-domain"
                  value={addForm.domain}
                  onChange={(e) => setAddForm((f) => ({ ...f, domain: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {domainKeys.map((d) => (
                    <option key={d} value={d}>
                      {DOMAIN_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="idea-tags">Nhãn (phẩy)</Label>
                <Input
                  id="idea-tags"
                  value={addForm.tags}
                  onChange={(e) => setAddForm((f) => ({ ...f, tags: e.target.value }))}
                  placeholder="rag, rerank"
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="idea-field">Lĩnh vực cụ thể</Label>
              <Select value={addForm.field} onValueChange={(v) => setAddForm((f) => ({ ...f, field: v }))}>
                <SelectTrigger id="idea-field" className="h-9 text-sm">
                  <SelectValue placeholder="Chọn lĩnh vực" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={IDEA_FIELD_AUTO} className="text-sm">
                    Tự động phân loại
                  </SelectItem>
                  {IDEA_FIELD_KEYS.map((f) => (
                    <SelectItem key={f} value={f} className="text-sm" title={IDEA_FIELD_HINTS[f]}>
                      {IDEA_FIELD_LABELS[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {addForm.field === IDEA_FIELD_AUTO && addForm.question.trim().length >= 15 && (
                <p className="text-[11px] text-muted-foreground">
                  Hệ thống sẽ gắn: <span className="font-medium text-chart-4">{IDEA_FIELD_LABELS[autoFieldPreview]}</span>{" "}
                  — đổi tay sau khi thêm nếu muốn.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Huỷ
            </Button>
            <Button onClick={() => void addIdea()} disabled={addBusy} className="gap-1.5">
              {addBusy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              Thêm ý tưởng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Xác nhận xoá ── */}
      <Dialog open={confirmDel !== null} onOpenChange={(o) => (!o ? setConfirmDel(null) : undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>Xoá ý tưởng này?</DialogTitle>
            <DialogDescription className="line-clamp-3">{confirmDel?.question}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDel(null)}>
              Giữ lại
            </Button>
            <Button
              variant="destructive"
              disabled={busyId === confirmDel?.id}
              onClick={() => confirmDel && void removeIdea(confirmDel.id)}
              className="gap-1.5"
            >
              {busyId === confirmDel?.id && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              Xoá hẳn
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
