"use client"
// MÀN BIÊN TẬP SÁCH (09/12/2026 · TB chỉ thị) — mở từ nút "Biên tập" trong
// module Dự án. Một cuốn sách gồm nhiều bài → nội dung rất dài nên KHÔNG dựng
// cả cuốn một lần: giao diện trình bày BẢN THẢO TỪNG PHẦN theo trình tự TB
// yêu cầu (Lời nói đầu → từng chương: đoạn mở + các bài → Lời kết, Tham khảo,
// Phụ lục). Phần chưa được viết hiển thị TRỐNG — TB yêu cầu agent viết dần.
//
// SỬA NỘI DUNG: mỗi mục có chế độ ĐỌC (render markdown như trình đọc blog) và
// chế độ SỬA (textarea) → lưu vào BookSection (bản đè riêng cho bản in sách,
// KHÔNG ghi đè bài đăng blog). Theo ngôn ngữ cuốn sách (Book.lang · TB chỉ thị
// 09/12: sách RAG dùng PHIÊN BẢN TIẾNG ANH): sách EN dùng bài gốc EN, nhãn mục
// tiếng Anh (Preface/Chapter…); sách VI dùng bản VI (fallback EN, có nhãn cảnh
// báo); "Phục hồi nguyên bản" bỏ bản đè.
//
// XUẤT FILE: PDF (soffice) · EPUB 3 · Leanpub (ZIP manuscript/ Markua) — xuất
// nguyên trạng các phần ĐÃ CÓ nội dung; các mục trống không nằm trong file.
import { useEffect, useMemo, useState } from "react"
import {
  ArrowLeft,
  BookText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileDown,
  Languages,
  Loader2,
  NotebookPen,
  Pencil,
  RefreshCw,
  Save,
  Undo2,
} from "lucide-react"
import { api, apiDelete, apiPut } from "@/lib/api-client"
import { StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtDateTimeVN, relTime } from "@/components/app/format"
import { ChapterPager } from "@/components/app/chapter-pager"
import { Reader } from "@/components/app/reader"
import {
  type ManuscriptResponse,
  type ManuscriptSaveResponse,
  type ManuscriptSectionContent,
  type ManuscriptSectionMeta,
  type ManuscriptSectionStatus,
  type ManuscriptSourceRef,
  WORDS_PER_PAGE,
} from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

const nf = (n: number) => n.toLocaleString("vi-VN")
const wc = (text: string) => (text.trim().match(/\S+/g) || []).length

// ── Chấm trạng thái mục trong mục lục ───────────────────────────────────────
const STATUS_HINT: Record<ManuscriptSectionStatus, string> = {
  edited: "Đã biên tập (bản TB/agent lưu)",
  original: "Nội dung gốc của bài",
  empty: "Chưa viết — để trống theo trình tự biên tập",
}

function StatusDot({ status }: { status: ManuscriptSectionStatus }) {
  return (
    <span
      className="flex size-2 shrink-0 items-center justify-center"
      title={STATUS_HINT[status]}
      aria-label={STATUS_HINT[status]}
    >
      {status === "edited" ? (
        <span className="size-1.5 rounded-full bg-primary" />
      ) : status === "original" ? (
        <span className="size-1.5 rounded-full border border-muted-foreground/60" />
      ) : (
        <span className="size-1.5 rounded-full border border-dashed border-muted-foreground/60" />
      )}
    </span>
  )
}

// ── Danh sách nguồn trích dẫn của một bài (xếp gọn, mở ra khi cần) ──────────
function SourcesList({ sources }: { sources: ManuscriptSourceRef[] }) {
  const [open, setOpen] = useState(false)
  if (!sources.length) return null
  return (
    <Card className="p-3 space-y-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <BookText className="size-4 text-primary" aria-hidden /> Nguồn trích dẫn ({sources.length})
        </span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ol className="space-y-1.5 border-t pt-2">
          {sources.map((s) => (
            <li key={`${s.citationNo}-${s.sourceTitle}`} className="flex gap-2 text-xs leading-relaxed">
              <Badge variant="outline" className="font-mono tabular-nums shrink-0 self-start h-fit">
                [{s.citationNo}]
              </Badge>
              <span className="min-w-0 flex-1 space-y-0.5">
                {s.claimText && <span className="block italic text-muted-foreground line-clamp-2">{s.claimText}</span>}
                <span className="block font-medium line-clamp-2">{s.sourceTitle}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                  {s.venue && <span>{s.venue}</span>}
                  {s.pubYear && <span>{s.pubYear}</span>}
                  {s.trustScore != null && <span className="tabular-nums">trust {s.trustScore.toFixed(2)}</span>}
                  {s.retracted && <Badge variant="destructive" className="h-4 px-1 text-[9px]">RÚT HỒI</Badge>}
                  {s.doiUrl && (
                    <a href={s.doiUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      DOI ↗
                    </a>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

// ── Một dòng trong mục lục bản thảo ────────────────────────────────────────
function TocItem({
  s,
  active,
  onSelect,
}: {
  s: ManuscriptSectionMeta
  active: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] leading-snug transition-colors",
        active ? "bg-accent font-medium" : "hover:bg-accent/60",
      )}
    >
      <StatusDot status={s.status} />
      <span className="min-w-0 flex-1 truncate">
        {s.kind === "article" && (
          <span className="font-mono text-[10px] tabular-nums text-muted-foreground mr-1">
            {String((s.articleIndex ?? 0) + 1).padStart(2, "0")}
          </span>
        )}
        {s.label}
      </span>
      {s.langUsed === "en" && (
        <Badge variant="outline" className="h-4 px-1 text-[9px] shrink-0 text-chart-4 border-chart-4/40">EN</Badge>
      )}
      {s.status === "edited" && <CircleCheck className="size-3 shrink-0 text-primary" aria-hidden />}
      {s.wordCount > 0 && (
        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground hidden sm:inline">
          {nf(s.wordCount)}
        </span>
      )}
    </button>
  )
}

// ── Mục lục (dùng chung: cột sticky desktop + collapsible mobile) ───────────
function TocTree({
  data,
  selectedKey,
  onSelect,
}: {
  data: ManuscriptResponse
  selectedKey: string | null
  onSelect: (key: string) => void
}) {
  const groups = useMemo(() => {
    type Group = { id: string; title: string; badge: string | null; items: ManuscriptSectionMeta[] }
    const gs: Group[] = []
    let cur: Group | null = null
    for (const s of data.sections) {
      if (s.kind === "front") {
        gs.push({ id: "front", title: "Mở đầu", badge: null, items: [s] })
        continue
      }
      if (s.kind === "back") continue
      // "chapter" = chương đã biên tập TRỌN (một mục duy nhất — không còn lead + bài rời)
      if (s.kind === "chapter-lead" || s.kind === "chapter") {
        cur = {
          id: s.key,
          title: s.chapterTitle ?? "",
          badge: `CH${String((s.chapterIndex ?? 0) + 1).padStart(2, "0")}`,
          items: [s],
        }
        gs.push(cur)
      } else {
        if (!cur) {
          cur = { id: "misc", title: "", badge: null, items: [] }
          gs.push(cur)
        }
        cur.items.push(s)
      }
    }
    const back = data.sections.filter((s) => s.kind === "back")
    if (back.length) gs.push({ id: "back", title: "Kết sách", badge: null, items: back })
    return gs
  }, [data])

  return (
    <nav className="space-y-3" aria-label="Mục lục bản thảo">
      {groups.map((g) => (
        <div key={g.id} className="space-y-0.5">
          <div className="flex items-center gap-1.5 px-2 pt-1">
            {g.badge && (
              <Badge className="bg-primary/90 text-primary-foreground font-mono text-[10px] tabular-nums">{g.badge}</Badge>
            )}
            <span className="text-xs font-semibold text-muted-foreground truncate">{g.title || "Chương"}</span>
          </div>
          <div className="space-y-0.5">
            {g.items.map((s) => (
              <TocItem key={s.key} s={s} active={selectedKey === s.key} onSelect={() => onSelect(s.key)} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}

// ── MÀN BIÊN TẬP (full-page) ───────────────────────────────────────────────
export function BookEditor({ bookId, onBack }: { bookId: string; onBack: () => void }) {
  const { toast } = useToast()
  const [data, setData] = useState<ManuscriptResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [sec, setSec] = useState<ManuscriptSectionContent | null>(null)
  const [secLoading, setSecLoading] = useState(false)
  const [secError, setSecError] = useState<string | null>(null)
  const [secTick, setSecTick] = useState(0)

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetConfirm, setResetConfirm] = useState(false)

  const meta = useMemo(
    () => data?.sections.find((s) => s.key === selectedKey) ?? null,
    [data, selectedKey],
  )
  const idx = useMemo(
    () => data?.sections.findIndex((s) => s.key === selectedKey) ?? -1,
    [data, selectedKey],
  )

  // nạp cấu trúc bản thảo
  useEffect(() => {
    let cancelled = false
    Promise.resolve()
      .then(() => {
        if (!cancelled) setLoading(true)
      })
      .then(() => api<ManuscriptResponse>(`/api/books/${bookId}/manuscript`))
      .then((r) => {
        if (cancelled) return
        setData(r)
        setError(null)
        setSelectedKey((cur) => (cur && r.sections.some((s) => s.key === cur) ? cur : (r.sections[0]?.key ?? null)))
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
  }, [bookId, reloadKey])

  // nạp nội dung mục đang chọn
  useEffect(() => {
    if (!selectedKey) return
    let cancelled = false
    Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setSecLoading(true)
          setSecError(null)
          setEditing(false)
          setDraft("")
          setResetConfirm(false)
        }
      })
      .then(() => api<ManuscriptSectionContent>(`/api/books/${bookId}/manuscript?key=${encodeURIComponent(selectedKey)}`))
      .then((d) => {
        if (!cancelled) setSec(d)
      })
      .catch((e: Error) => {
        if (!cancelled) setSecError(e.message)
      })
      .finally(() => {
        if (!cancelled) setSecLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [bookId, selectedKey, secTick])

  const reloadOutline = () => setReloadKey((k) => k + 1)
  const reloadSection = () => setSecTick((t) => t + 1)

  async function save() {
    if (!selectedKey) return
    setSaving(true)
    try {
      const res = await apiPut<ManuscriptSaveResponse>(`/api/books/${bookId}/manuscript`, {
        key: selectedKey,
        contentMd: draft,
      })
      const nonEmpty = draft.trim().length > 0
      toast({
        description: nonEmpty
          ? `Đã lưu mục — ${nf(res.wordCount)} từ`
          : "Đã lưu (nội dung trống — mục về trạng thái chưa viết)",
      })
      setSec((s) =>
        s
          ? {
              ...s,
              contentMd: draft,
              status: nonEmpty ? "edited" : "empty",
              wordCount: res.wordCount,
              updatedAt: res.updatedAt,
            }
          : s,
      )
      setEditing(false)
      reloadOutline()
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  async function resetOverride() {
    if (!selectedKey) return
    setResetting(true)
    try {
      await apiDelete(`/api/books/${bookId}/manuscript?key=${encodeURIComponent(selectedKey)}`)
      toast({ description: "Đã bỏ bản đè — mục trở lại nội dung gốc của bài" })
      setResetConfirm(false)
      reloadSection()
      reloadOutline()
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    } finally {
      setResetting(false)
    }
  }

  function download(format: "pdf" | "epub" | "leanpub") {
    const a = document.createElement("a")
    a.href = `/api/books/${bookId}/export?format=${format}`
    a.download = ""
    document.body.appendChild(a)
    a.click()
    a.remove()
    toast({
      description:
        format === "pdf"
          ? "Đang dựng PDF (LibreOffice headless) — cuốn dài có thể mất ~1 phút, trình duyệt sẽ tự tải file."
          : format === "epub"
            ? "Đang đóng gói EPUB — file sẽ tải về trong giây lát."
            : "Đang đóng gói Leanpub (manuscript/ ZIP) — file sẽ tải về trong giây lát.",
    })
  }

  const go = (i: number) => {
    const list = data?.sections
    if (!list || i < 0 || i >= list.length) return
    setSelectedKey(list[i].key)
  }

  // ── giao diện ──
  if (loading && !data) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4" aria-label="Đang tải bản thảo">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
        <div className="grid lg:grid-cols-[300px_1fr] gap-4">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    )
  }
  if (error && !data) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <Button variant="outline" size="sm" onClick={onBack} className="gap-1.5">
          <ArrowLeft className="size-4" aria-hidden /> Giá sách
        </Button>
        <Alert variant="destructive">
          <AlertTitle>Không tải được bản thảo</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={reloadOutline} className="gap-1.5">
              <RefreshCw className="size-4" aria-hidden /> Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }
  if (!data) return null
  const b = data.book
  const st = data.stats

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      {/* ── Thanh công cụ ── */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onBack} className="gap-1.5">
          <ArrowLeft className="size-4" aria-hidden /> Giá sách
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-lg font-semibold leading-snug flex items-center gap-2">
            <NotebookPen className="size-5 text-primary shrink-0" aria-hidden />
            <span className="truncate">{b.title}</span>
          </h2>
          <p className="text-xs text-muted-foreground truncate">
            {b.author && <span className="font-medium">{b.author}</span>}
            {b.author && b.subtitle && <span> · </span>}
            {b.subtitle && <span className="truncate">{b.subtitle}</span>}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={reloadOutline} aria-label="Làm mới bản thảo" className="size-8">
          <RefreshCw className="size-4" aria-hidden />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="gap-1.5">
              <FileDown className="size-4" aria-hidden /> Xuất bản thảo
              <ChevronDown className="size-3.5" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Xuất nguyên trạng các phần đã có</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => download("pdf")} className="gap-2">
              <span className="font-mono text-[10px] w-12 shrink-0">PDF</span>
              <span className="text-xs leading-snug">Bản in khổ 15.5×23.5cm — LibreOffice dựng, mất ~1 phút</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => download("epub")} className="gap-2">
              <span className="font-mono text-[10px] w-12 shrink-0">EPUB</span>
              <span className="text-xs leading-snug">EPUB 3 — đọc Apple Books / Calibre / ứng dụng đọc sách</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => download("leanpub")} className="gap-2">
              <span className="font-mono text-[10px] w-12 shrink-0">LEANPUB</span>
              <span className="text-xs leading-snug">ZIP manuscript/ (Book.txt + Markua .md) — nộp thẳng vào Leanpub</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* ── Thống kê bản thảo ── */}
      {/* FIX CHIA TRANG (TB 10/12): chip "Tổng từ ≈ N trang" trước đây trộn 2 loại
          từ (đã biên tập + chất liệu thô gồm refs/appendix rời sẽ lược khi gộp)
          thành 1 con số trang gây hiểu lầm. Nay tách bạch 4 con số riêng. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
        {[
          { v: String(st.chapterCount), l: "Chương chủ đề" },
          { v: String(st.articleCount), l: `Bài (${st.publishedCount} đã đăng)` },
          { v: nf(st.editedWords), l: "Từ đã biên tập (" + st.editedSections + " mục)" },
          { v: "≈ " + nf(st.editedPages), l: "Trang in phần đã biên tập · 300 từ/trang" },
          { v: nf(st.materialWords), l: "Chất liệu gốc chờ biên tập (" + st.pendingChapters + " chương)" },
          st.bookLang === "en"
            ? { v: "EN", l: "Sách tiếng Anh — bài bản gốc EN" }
            : { v: String(st.missingVi), l: st.missingVi > 0 ? "Bài chưa có bản VI" : "Đủ bản VI" },
          { v: relTime(st.generatedAt), l: "Cập nhật" },
        ].map((c, i) => (
          <div key={i} className="rounded-lg border p-2.5 space-y-0.5">
            <div className={cn("text-base font-bold tabular-nums leading-none", i === 5 && st.bookLang === "vi" && st.missingVi > 0 && "text-chart-4")}>
              {c.v}
            </div>
            <div className="text-[11px] text-muted-foreground leading-snug">{c.l}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-4 items-start">
        {/* ── Mục lục: sticky desktop · collapsible mobile ── */}
        <div className="hidden lg:block sticky top-0 rounded-xl border p-2 max-h-[calc(100dvh-8rem)] overflow-hidden">
          <ScrollArea className="h-[calc(100dvh-10rem)] thin-scroll">
            <div className="pr-1.5">
              <TocTree data={data} selectedKey={selectedKey} onSelect={setSelectedKey} />
            </div>
          </ScrollArea>
        </div>
        <Collapsible className="lg:hidden rounded-xl border p-2">
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <BookText className="size-4 text-primary" aria-hidden /> Mục lục ({data.sections.length} mục)
            </span>
            <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="pt-2">
              <TocTree data={data} selectedKey={selectedKey} onSelect={setSelectedKey} />
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* ── Panel nội dung mục ── */}
        <section className="min-w-0" aria-label="Nội dung mục đang biên tập">
          {secLoading ? (
            <div className="space-y-3" aria-label="Đang tải nội dung mục">
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-72 w-full" />
            </div>
          ) : secError ? (
            <Alert variant="destructive">
              <AlertTitle>Không tải được nội dung mục</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{secError}</p>
                <Button variant="outline" size="sm" onClick={reloadSection} className="gap-1.5">
                  <RefreshCw className="size-4" aria-hidden /> Thử lại
                </Button>
              </AlertDescription>
            </Alert>
          ) : sec && meta ? (
            <div className="space-y-3">
              {/* breadcrumb + tiêu đề mục */}
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground flex items-center gap-1 flex-wrap">
                  <span>
                    {meta.kind === "front"
                      ? "Mở đầu"
                      : meta.kind === "back"
                        ? "Kết sách"
                        : meta.kind === "chapter"
                          ? st.bookLang === "en"
                            ? "Full chapter"
                            : "Trọn chương"
                          : meta.kind === "chapter-lead"
                            ? st.bookLang === "en"
                              ? "Chapter opening"
                              : "Đoạn mở chương"
                            : "Bài trong chương"}
                  </span>
                  {meta.chapterTitle && (
                    <>
                      <ChevronRight className="size-3" aria-hidden />
                      <span className="truncate max-w-[240px] sm:max-w-sm">
                        CH{String((meta.chapterIndex ?? 0) + 1).padStart(2, "0")} · {meta.chapterTitle}
                      </span>
                    </>
                  )}
                </p>
                <h3 className="font-serif text-xl font-semibold leading-snug">
                  {sec.article
                    ? `${(meta.articleIndex ?? 0) + 1}. ${sec.article.displayTitle}`
                    : meta.kind === "chapter"
                      ? st.bookLang === "en"
                        ? `Chapter ${(meta.chapterIndex ?? 0) + 1} — ${meta.chapterTitle ?? ""}`
                        : `Chương ${(meta.chapterIndex ?? 0) + 1} · ${meta.chapterTitle ?? ""}`
                      : meta.kind === "chapter-lead"
                        ? st.bookLang === "en"
                          ? `Chapter ${(meta.chapterIndex ?? 0) + 1} opening`
                          : `Đoạn mở chương ${(meta.chapterIndex ?? 0) + 1}`
                        : meta.label}
                </h3>
                {meta.kind === "chapter" && (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {st.bookLang === "en" ? (
                      <>Chapter edited into one continuous text from the original articles: per-article
                      illustrations and per-article reference lists were removed — all citations now live in
                      the book-level References section. The original articles remain untouched in the
                      Projects module.</>
                    ) : (
                      <>Chương đã biên tập trọn từ các bài gốc: ảnh minh hoạ riêng từng bài và References
                      rời từng bài đã bỏ — trích dẫn gộp về mục Tham khảo của sách. Bài gốc vẫn nằm nguyên
                      trong module Dự án (chất liệu của chương).</>
                    )}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <StatusDot status={sec.status} />
                  <span>{STATUS_HINT[sec.status]}</span>
                  <span>
                    · {nf(sec.wordCount)} từ
                    {sec.wordCount >= WORDS_PER_PAGE
                      ? ` · ≈ ${Math.max(1, Math.round(sec.wordCount / WORDS_PER_PAGE))} trang in`
                      : ""}
                  </span>
                  {sec.updatedAt && <span>· lưu {fmtDateTimeVN(sec.updatedAt)}</span>}
                  {sec.langUsed && (
                    <Badge variant="outline" className={cn("h-4.5 px-1.5 text-[10px] gap-1", sec.langUsed === "en" && "text-chart-4 border-chart-4/40")}>
                      <Languages className="size-3" aria-hidden />
                      {sec.langUsed === "vi" ? "Bản VI" : "Bản gốc EN"}
                    </Badge>
                  )}
                  {sec.article && <StatusBadge status={sec.article.status} className="text-[10px]" />}
                  {sec.article && <TierBadge tier={sec.article.tier} className="text-[10px]" />}
                  {sec.article?.viEditedByTb && (
                    <Badge variant="outline" className="h-4.5 px-1.5 text-[10px]">TB đã duyệt bản VI</Badge>
                  )}
                </div>
                {sec.langUsed === "en" && st.bookLang === "vi" && (
                  <p className="text-[11px] leading-relaxed text-chart-4/90">
                    Bài này chưa có bản dịch VI — bản thảo tạm dùng bản gốc EN. Khi Cổng 2 duyệt xong bản dịch, mục
                    này tự chuyển sang bản VI (trừ khi TB đã lưu bản đè).
                  </p>
                )}
              </div>

              {/* thân mục: đọc hoặc sửa — mục DÀI (>2 trang ước tính) đọc theo
                  trang ≈300 từ kèm mục lục con theo heading (TB 10/12 — fix 1
                  chương = 1 khối cuộn vô tận); mục ngắn đọc trọn như cũ */}
              {!editing ? (
                <div className="space-y-3">
                  {sec.contentMd ? (
                    <Card className="p-4 md:p-6">
                      {sec.wordCount > WORDS_PER_PAGE * 2 ? (
                        <ChapterPager key={sec.key} contentMd={sec.contentMd} />
                      ) : (
                        <Reader contentMd={sec.contentMd} />
                      )}
                    </Card>
                  ) : (
                    <div className="rounded-xl border border-dashed p-6 text-center space-y-2">
                      <NotebookPen className="size-6 mx-auto text-muted-foreground/60" aria-hidden />
                      <p className="text-sm font-medium">Phần này chưa được viết</p>
                      <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
                        Để trống theo trình tự biên tập: Lời nói đầu → từng chương → Tham khảo, Phụ lục. Khi TB
                        yêu cầu, agent sẽ viết phần này; TB cũng có thể bấm “Sửa mục này” để tự viết ngay.
                      </p>
                    </div>
                  )}
                  {sec.article && sec.article.sources.length > 0 && <SourcesList sources={sec.article.sources} />}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => { setDraft(sec.contentMd); setEditing(true) }} className="gap-1.5">
                      <Pencil className="size-3.5" aria-hidden /> Sửa mục này
                    </Button>
                    {sec.status === "edited" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setResetConfirm(true)}
                        className="gap-1.5"
                        disabled={resetting}
                      >
                        {resetting ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Undo2 className="size-3.5" aria-hidden />}
                        Phục hồi nguyên bản
                      </Button>
                    )}
                    {resetConfirm && (
                      <span className="inline-flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-2.5 py-1.5">
                        <span className="text-xs">Bỏ bản đè đã lưu?</span>
                        <Button variant="destructive" size="sm" className="h-7 px-2.5 text-xs" onClick={resetOverride} disabled={resetting}>
                          Xoá bản đè
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setResetConfirm(false)}>
                          Giữ
                        </Button>
                      </span>
                    )}
                    <div className="ml-auto hidden sm:flex items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => go(idx - 1)} disabled={idx <= 0} aria-label="Mục trước">
                        <ChevronLeft className="size-4" aria-hidden />
                      </Button>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        Mục {idx + 1}/{data.sections.length}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => go(idx + 1)}
                        disabled={idx >= data.sections.length - 1}
                        aria-label="Mục sau"
                      >
                        <ChevronRight className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                  <div className="flex sm:hidden items-center justify-between gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => go(idx - 1)} disabled={idx <= 0}>
                      <ChevronLeft className="size-4" aria-hidden /> Trước
                    </Button>
                    <span className="text-[11px] text-muted-foreground tabular-nums">Mục {idx + 1}/{data.sections.length}</span>
                    <Button variant="outline" size="sm" onClick={() => go(idx + 1)} disabled={idx >= data.sections.length - 1}>
                      Sau <ChevronRight className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                        e.preventDefault()
                        void save()
                      }
                    }}
                    className="min-h-[60vh] font-mono text-[13px] leading-relaxed"
                    aria-label="Nội dung mục (markdown)"
                    placeholder="Viết bằng Markdown — heading, đoạn văn, bảng, code…"
                  />
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Lưu chỉ áp cho <strong>bản thảo in sách</strong> (BookSection) — bài đăng blog giữ nguyên,
                    không bị ghi đè. Ctrl/⌘+S để lưu nhanh.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={save} disabled={saving} className="gap-1.5">
                      {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
                      Lưu mục
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setEditing(false); setDraft("") }} disabled={saving}>
                      Huỷ
                    </Button>
                    <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
                      {nf(wc(draft))} từ
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <BookText className="size-6 mx-auto text-muted-foreground/60" aria-hidden />
              <p className="text-sm text-muted-foreground pt-1">Chọn một mục trong mục lục để xem và biên tập.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
