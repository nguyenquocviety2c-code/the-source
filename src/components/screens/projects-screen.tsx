"use client"
// MÀN: Dự án — GIÁ SÁCH (28/11/2026 · TB chỉ thị): module Dự án là TẬP HỢP CÁC
// DỰ ÁN CÓ KẾ HOẠCH CHUYỂN THÀNH SÁCH. Bài viết/đề tài THƯỜNG không nằm ở đây —
// chúng nằm ở Hàng chờ duyệt (Cổng 1/2) và Thư viện.
// 29/11/2026 — TÁI CẤU TRÚC THEO CHƯƠNG THỰC SỰ (TB chỉ thị): mỗi sách chia thành
// các CHƯƠNG CHỦ ĐỀ; bài viết nào phù hợp chương nào được cập nhật thẳng vào
// chương đấy (một chương gom NHIỀU bài). Thống kê tổng từ + quy đổi trang sách
// (@300 từ/trang) hiển thị ngay để theo dõi tích luỹ; khi số lượng và những gì
// tích luỹ đủ thì mới bước vào giai đoạn biên tập (việc của tương lai).
import { useEffect, useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Languages,
  ListPlus,
  Loader2,
  NotebookPen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react"
import { api, apiPatch, apiPost, apiDelete } from "@/lib/api-client"
import { DomainBadge, ScoreBadge, StatusBadge } from "@/components/app/badges"
import { fmtDateVN, relTime } from "@/components/app/format"
import { Pager, usePager } from "@/components/app/pager"
import { ReaderDialog } from "@/components/app/reader-dialog"
import { BookEditor } from "@/components/screens/book-editor"
import {
  WORDS_PER_PAGE,
  type BookArticleCandidate,
  type BookCard,
  type BookChapter,
  type BookChapterArticle,
  type BooksResponse,
} from "@/lib/types"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

const nf = (n: number) => n.toLocaleString("vi-VN")

// ── Thẻ sách trên giá ─────────────────────────────────────────────────────
function BookTile({ b, onOpen, onEdit }: { b: BookCard; onOpen: () => void; onEdit: () => void }) {
  const pct = b.articleCount > 0 ? Math.round((b.publishedCount / b.articleCount) * 100) : 0
  // 09/12 · TB chỉ thị: bấm ảnh bìa → mở ảnh bìa BẢN PHÓNG TO (dialog riêng,
  // stopPropagation để không mở hộp thoại chi tiết sách)
  const [coverZoom, setCoverZoom] = useState(false)
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`Mở sách: ${b.title}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen()
        }
      }}
      className="cursor-pointer p-0 gap-0 overflow-hidden text-left hover:border-primary/40 hover:shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex">
        {b.coverImage ? (
          <>
            {/* ảnh bìa local tĩnh trong public/ — không cần next/image; bấm để phóng to */}
            <button
              type="button"
              className="relative shrink-0 cursor-zoom-in group/cover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={(e) => {
                e.stopPropagation()
                setCoverZoom(true)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  e.stopPropagation()
                  setCoverZoom(true)
                }
              }}
              aria-label={`Phóng to ảnh bìa sách: ${b.title}`}
            >
              <img
                src={b.coverImage}
                alt={`Bìa sách ${b.title}`}
                className="w-24 sm:w-28 h-32 sm:h-40 object-cover"
                loading="lazy"
              />
              <span
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 group-hover/cover:bg-black/25 transition-colors"
                aria-hidden
              >
                <ZoomIn className="size-6 text-white opacity-0 drop-shadow-sm transition-opacity group-hover/cover:opacity-100" aria-hidden />
              </span>
            </button>
            {/* dialog phóng to bìa */}
            <Dialog open={coverZoom} onOpenChange={setCoverZoom}>
              <DialogContent className="max-w-2xl w-[95vw] gap-0 p-3 sm:p-4">
                <DialogHeader className="sr-only">
                  <DialogTitle>Bìa sách {b.title}</DialogTitle>
                  <DialogDescription>Ảnh bìa bản phóng to</DialogDescription>
                </DialogHeader>
                <div className="flex flex-col items-center gap-3">
                  <img
                    src={b.coverImage}
                    alt={`Bìa sách ${b.title} — bản phóng to`}
                    className="mx-auto max-h-[72vh] w-auto object-contain rounded-md shadow-md"
                  />
                  <div className="text-center space-y-0.5">
                    <p className="font-serif text-sm font-semibold leading-snug">{b.title}</p>
                    {b.subtitle && <p className="text-xs text-muted-foreground leading-snug">{b.subtitle}</p>}
                    <p className="text-[11px] text-muted-foreground pt-0.5">Bấm ngoài ảnh hoặc Esc để đóng</p>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <div className="w-24 sm:w-28 h-32 sm:h-40 shrink-0 bg-linear-to-b from-primary/15 to-primary/5 flex items-center justify-center" aria-hidden>
            <BookOpen className="size-8 text-primary/50" />
          </div>
        )}
        <div className="flex-1 min-w-0 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge className="bg-primary text-primary-foreground text-[11px]">Sách</Badge>
            <span className="text-[11px] text-muted-foreground shrink-0">{relTime(b.createdAt)}</span>
          </div>
          <h3 className="font-serif font-semibold leading-snug line-clamp-2">{b.title}</h3>
          {b.subtitle && <p className="text-xs text-muted-foreground line-clamp-2">{b.subtitle}</p>}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span>
                {b.articleCount} bài trong {b.chapterCount} chương · {b.publishedCount} đã đăng
              </span>
              <span>
                {nf(b.totalWords)} từ ≈ {nf(b.estimatedPages)} trang
              </span>
            </div>
            <Progress value={pct} className="h-1.5" aria-label={`Tiến độ sách: ${pct}% bài đã xuất bản`} />
            <div className="flex items-center gap-1.5 pt-0.5">
              <DomainBadge domain={b.domain} />
              <Badge variant="outline" className="text-[10px] tabular-nums">{b.chapterCount} chương</Badge>
              <Badge variant="outline" className="text-[10px] tabular-nums">{b.articleCount} bài</Badge>
            </div>
          </div>
          <div className="flex justify-end pt-1.5">
            <Button
              variant="outline"
              size="sm"
              className="min-h-8 gap-1.5 h-8 px-2.5 text-xs"
              onClick={(e) => {
                e.stopPropagation()
                onEdit()
              }}
              aria-label={`Mở trình biên tập cuốn sách: ${b.title}`}
            >
              <NotebookPen className="size-3.5" aria-hidden /> Biên tập
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ── Một dòng bài trong chương ──────────────────────────────────────────────
function ChapterArticleRow({
  bookId,
  chapterId,
  a,
  index,
  editing,
  busy,
  onRead,
  onChanged,
}: {
  bookId: string
  chapterId: string
  a: BookChapterArticle
  index: number
  editing: boolean
  busy: boolean
  onRead: (slug: string) => void
  onChanged: () => void
}) {
  const { toast } = useToast()
  const [pending, setPending] = useState(false)

  async function act(fn: () => Promise<unknown>, okMsg: string) {
    setPending(true)
    try {
      await fn()
      toast({ description: okMsg })
      onChanged()
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    } finally {
      setPending(false)
    }
  }

  const isBusy = busy || pending
  return (
    <li
      className={cn(
        "group flex items-center gap-2.5 rounded-lg border p-2.5 transition-colors",
        !isBusy && "hover:bg-accent",
      )}
    >
      <button
        type="button"
        disabled={isBusy}
        onClick={() => onRead(a.slug)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-wait"
        aria-label={`Đọc bài: ${a.title}`}
      >
        <Badge variant="outline" className="font-mono text-[10px] tabular-nums shrink-0">
          {String(index + 1).padStart(2, "0")}
        </Badge>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block text-sm font-medium leading-snug line-clamp-1">{a.title}</span>
          <span className="flex flex-wrap items-center gap-1 pt-0.5">
            <StatusBadge status={a.status} className="text-[10px]" />
            {a.avgScore != null && <ScoreBadge score={a.avgScore} />}
            {a.wordCount != null && (
              <span className="text-[10px] text-muted-foreground tabular-nums">{nf(a.wordCount)} từ</span>
            )}
            {a.viReady && (
              <Badge variant="outline" className="text-[10px] gap-0.5">
                <Languages className="size-3" aria-hidden /> VI sẵn sàng
              </Badge>
            )}
          </span>
        </span>
        <BookOpen className="size-4 shrink-0 text-muted-foreground/70" aria-hidden />
      </button>
      {editing && (
        <span className="flex shrink-0 items-center gap-0.5" aria-label="Sắp xếp bài trong chương">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            disabled={isBusy || index === 0}
            aria-label={`Đưa bài ${index + 1} lên trên`}
            onClick={() => act(() => apiPatch(`/api/books/${bookId}/chapters/${chapterId}/articles`, { articleId: a.id, move: "up" }), "Đã dịch bài lên")}
          >
            <ArrowUp className="size-3.5" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            disabled={isBusy}
            aria-label={`Đưa bài ${index + 1} xuống dưới`}
            onClick={() => act(() => apiPatch(`/api/books/${bookId}/chapters/${chapterId}/articles`, { articleId: a.id, move: "down" }), "Đã dịch bài xuống")}
          >
            <ArrowDown className="size-3.5" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-destructive hover:text-destructive"
            disabled={isBusy}
            aria-label={`Gỡ bài ${a.title} khỏi chương`}
            onClick={() => act(() => apiDelete(`/api/books/${bookId}/chapters/${chapterId}/articles?articleId=${a.id}`), "Đã gỡ bài khỏi chương")}
          >
            <X className="size-3.5" aria-hidden />
          </Button>
        </span>
      )}
    </li>
  )
}

// ── Một chương chủ đề của sách ────────────────────────────────────────────
function ChapterSection({
  bookId,
  ch,
  index,
  editing,
  busy,
  onRead,
  onChanged,
  onAssignArticles,
  onEditChapter,
}: {
  bookId: string
  ch: BookChapter
  index: number
  editing: boolean
  busy: boolean
  onRead: (slug: string) => void
  onChanged: () => void
  onAssignArticles: (ch: BookChapter) => void
  onEditChapter: (ch: BookChapter) => void
}) {
  const { toast } = useToast()
  const [pending, setPending] = useState(false)
  const words = ch.articles.reduce((s, a) => s + (a.wordCount ?? 0), 0)
  const isBusy = busy || pending

  async function act(fn: () => Promise<unknown>, okMsg: string) {
    setPending(true)
    try {
      await fn()
      toast({ description: okMsg })
      onChanged()
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-xl border p-3 space-y-2" aria-label={`Chương ${index + 1}: ${ch.title}`}>
      <div className="flex items-start gap-2.5">
        <Badge className="bg-primary text-primary-foreground font-mono text-[10px] tabular-nums shrink-0 mt-0.5">
          CH{String(index + 1).padStart(2, "0")}
        </Badge>
        <div className="min-w-0 flex-1 space-y-1">
          <h4 className="text-sm font-semibold leading-snug">{ch.title}</h4>
          {ch.description && (
            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{ch.description}</p>
          )}
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {ch.articles.length} bài{words > 0 && <> · {nf(words)} từ</>}
          </p>
        </div>
        {editing && (
          <span className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              disabled={isBusy}
              aria-label={`Chỉnh sửa chương ${index + 1}`}
              onClick={() => onEditChapter(ch)}
            >
              <Pencil className="size-3.5" aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-destructive hover:text-destructive"
              disabled={isBusy}
              aria-label={`Xoá chương ${index + 1}: ${ch.title}`}
              onClick={() => act(() => apiDelete(`/api/books/${bookId}/chapters/${ch.id}`), "Đã xoá chương (bài được gỡ về trạng thái chưa phân chương)")}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          </span>
        )}
      </div>

      {ch.articles.length > 0 ? (
        <ul className="space-y-1.5">
          {ch.articles.map((a, i) => (
            <ChapterArticleRow
              key={a.id}
              bookId={bookId}
              chapterId={ch.id}
              a={a}
              index={i}
              editing={editing}
              busy={isBusy}
              onRead={onRead}
              onChanged={onChanged}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground/80 italic rounded-lg border border-dashed p-2.5">
          Chưa có bài nào — gán bài phù hợp vào chương này khi có bài mới.
        </p>
      )}

      {editing && (
        <div className="flex justify-end pt-0.5">
          <Button
            variant="outline"
            size="sm"
            className="min-h-9 gap-1.5"
            disabled={isBusy}
            onClick={() => onAssignArticles(ch)}
          >
            <ListPlus className="size-4" aria-hidden /> Gán bài vào chương
          </Button>
        </div>
      )}
    </section>
  )
}

// ── Dialog gán bài vào chương (ứng viên + điểm gợi ý) ─────────────────────
function AssignArticlesDialog({
  bookId,
  chapter,
  onClose,
  onChanged,
}: {
  bookId: string
  chapter: BookChapter | null
  onClose: () => void
  onChanged: () => void
}) {
  const { toast } = useToast()
  const [cands, setCands] = useState<BookArticleCandidate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [assigning, setAssigning] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!chapter) return
    let cancelled = false
    setCands(null)
    setError(null)
    api<{ candidates: BookArticleCandidate[] }>(
      `/api/books/${bookId}/available-articles?chapterId=${chapter.id}`,
    )
      .then((r) => {
        if (!cancelled) setCands(r.candidates)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [bookId, chapter, tick])

  async function assign(articleId: string) {
    if (!chapter) return
    setAssigning(articleId)
    try {
      await apiPost(`/api/books/${bookId}/chapters/${chapter.id}/articles`, { articleId })
      toast({ description: `Đã gán bài vào chương "${chapter.title}"` })
      onChanged()
      setTick((t) => t + 1) // nạp lại danh sách ứng viên
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    } finally {
      setAssigning(null)
    }
  }

  if (!chapter) return null
  const kw = q.trim().toLowerCase()
  const filtered = (cands ?? []).filter(
    (c) =>
      !kw ||
      c.title.toLowerCase().includes(kw) ||
      (c.summary ?? "").toLowerCase().includes(kw) ||
      (c.projectCode ?? "").toLowerCase().includes(kw),
  )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl w-[95vw] h-[85vh] gap-0 p-0 flex flex-col overflow-hidden">
        <DialogHeader className="p-4 pb-3 border-b space-y-1.5 text-left shrink-0">
          <DialogTitle className="text-left font-serif font-semibold leading-snug flex items-center gap-2">
            <ListPlus className="size-5 text-primary" aria-hidden /> Gán bài vào chương
          </DialogTitle>
          <DialogDescription className="text-left">
            Chương <strong>{chapter.title}</strong> — bài phù hợp chủ đề nào sẽ gán thẳng vào chương đấy.
            Điểm gợi ý (khớp từ khoá chủ đề) chỉ để tham khảo, quyết định cuối là của TB.
          </DialogDescription>
          <div className="relative pt-1">
            <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tiêu đề, tóm tắt, mã đề tài…"
              className="pl-8"
              aria-label="Tìm bài ứng viên"
            />
          </div>
        </DialogHeader>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full thin-scroll">
            <div className="px-4 py-3 space-y-2">
              {error ? (
                <Alert variant="destructive">
                  <AlertTitle>Không tải được danh sách bài</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : cands === null ? (
                <div className="space-y-2 py-2" aria-label="Đang tải bài ứng viên">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center leading-relaxed">
                  Không còn bài nào chưa phân chương — toàn bộ bài viết khả dụng đã được gán vào các chương.
                </p>
              ) : (
                <ul className="space-y-2">
                  {filtered.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 rounded-lg border p-2.5">
                      <Badge
                        variant={c.suggestScore >= 20 ? "default" : "outline"}
                        className={cn(
                          "text-[10px] tabular-nums shrink-0 w-12 justify-center",
                          c.suggestScore >= 20 && "bg-primary text-primary-foreground",
                        )}
                        aria-label={`Điểm gợi ý khớp chủ đề: ${c.suggestScore}%`}
                      >
                        {c.suggestScore}%
                      </Badge>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-medium leading-snug line-clamp-2">{c.title}</p>
                        <p className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                          {c.projectCode && <span className="font-mono">{c.projectCode}</span>}
                          <StatusBadge status={c.status} className="text-[10px]" />
                          {c.wordCount != null && <span className="tabular-nums">{nf(c.wordCount)} từ</span>}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-9 shrink-0"
                        disabled={assigning !== null}
                        onClick={() => assign(c.id)}
                        aria-label={`Gán bài ${c.title} vào chương ${chapter.title}`}
                      >
                        {assigning === c.id ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden />
                        ) : (
                          "Gán"
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Dialog thêm/sửa chương ────────────────────────────────────────────────
function ChapterFormDialog({
  bookId,
  chapter,
  onClose,
  onSaved,
}: {
  bookId: string
  chapter: BookChapter | null // null = tạo mới
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [title, setTitle] = useState(chapter?.title ?? "")
  const [description, setDescription] = useState(chapter?.description ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!title.trim()) {
      setError("Tên chương không được rỗng")
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (chapter) {
        await apiPatch(`/api/books/${bookId}/chapters/${chapter.id}`, { title, description })
        toast({ description: "Đã cập nhật chương" })
      } else {
        await apiPost(`/api/books/${bookId}/chapters`, { title, description })
        toast({ description: "Đã thêm chương mới" })
      }
      onSaved()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg w-[95vw]">
        <DialogHeader>
          <DialogTitle className="text-left">{chapter ? "Sửa chương" : "Thêm chương mới"}</DialogTitle>
          <DialogDescription className="text-left leading-relaxed">
            Mô tả phạm vi chủ đề giúp gán đúng bài sau này (các thuật ngữ đặc trưng — HyDE, RRF,
            GraphRAG… — cũng được dùng để gợi ý khớp bài).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="chapter-title">Tên chương</Label>
            <Input
              id="chapter-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="vd: Fusion & Rerank — hợp nhất nhiều luồng retrieval"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="chapter-desc">Mô tả phạm vi (tuỳ chọn)</Label>
            <Textarea
              id="chapter-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Chương này đón những bài về…"
              rows={3}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={save} disabled={saving || !title.trim()}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} {chapter ? "Lưu" : "Thêm chương"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Hộp thoại sách: thống kê + các chương (phân trang 10/trang) ───────────
function BookDialog({
  book,
  editing,
  onToggleEditing,
  onClose,
  onRead,
  onChanged,
  onAssignArticles,
  onEditChapter,
  onAddChapter,
  onEditBook,
}: {
  book: BookCard | null
  editing: boolean
  onToggleEditing: (v: boolean) => void
  onClose: () => void
  onRead: (slug: string) => void
  onChanged: () => void
  onAssignArticles: (ch: BookChapter) => void
  onEditChapter: (ch: BookChapter) => void
  onAddChapter: (bookId: string) => void
  onEditBook: (bookId: string) => void
}) {
  // hook đứng trước mọi return — dialog mở/đóng không làm đổi thứ tự hook
  const { toast } = useToast()
  const pager = usePager(book?.chapters.length ?? 0, book?.id)
  const moveChapter = async (ch: BookChapter, dir: "up" | "down") => {
    if (!book) return
    try {
      await apiPatch(`/api/books/${book.id}/chapters/${ch.id}`, { move: dir })
      onChanged()
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message })
    }
  }
  if (!book) return null
  const b = book
  const pageItems = b.chapters.slice(pager.start, pager.end)
  const pct = b.articleCount > 0 ? Math.round((b.publishedCount / b.articleCount) * 100) : 0
  return (
    <Dialog open onOpenChange={(o) => !o && (onToggleEditing(false), onClose())}>
      <DialogContent className="max-w-3xl w-[95vw] h-[90vh] gap-0 p-0 flex flex-col overflow-hidden">
        <DialogHeader className="p-4 md:p-4 pb-3 border-b space-y-2 text-left shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="bg-primary text-primary-foreground text-[11px]">Sách</Badge>
            <DomainBadge domain={b.domain} />
            <Badge variant="outline" className="text-[10px] tabular-nums">{b.chapterCount} chương</Badge>
            <Badge variant="outline" className="text-[10px] tabular-nums">{b.articleCount} bài</Badge>
            <Button
              variant="outline"
              size="sm"
              className="min-h-9 gap-1.5"
              onClick={() => onEditBook(b.id)}
              aria-label="Mở trình biên tập cuốn sách (trang đầy đủ)"
            >
              <NotebookPen className="size-3.5" aria-hidden /> Biên tập
            </Button>
            <Button
              variant={editing ? "default" : "outline"}
              size="sm"
              className="min-h-9 ml-auto gap-1.5"
              onClick={() => onToggleEditing(!editing)}
              aria-pressed={editing}
            >
              <Pencil className="size-3.5" aria-hidden /> {editing ? "Đang chỉnh sửa" : "Chỉnh sửa chương"}
            </Button>
          </div>
          <DialogTitle className="text-left font-serif font-semibold leading-snug">{b.title}</DialogTitle>
          {b.subtitle && (
            <DialogDescription className="text-left leading-snug">{b.subtitle}</DialogDescription>
          )}
          <p className="text-[11px] text-muted-foreground">Tạo {fmtDateVN(b.createdAt)}</p>
        </DialogHeader>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full thin-scroll">
            <div className="px-4 md:px-6 py-4 md:py-4 space-y-4">
              {b.description && (
                <p className="text-sm leading-relaxed text-muted-foreground">{b.description}</p>
              )}

              {/* ── Thống kê tích luỹ ── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none">{b.chapterCount}</div>
                  <div className="text-[11px] text-muted-foreground">Chương chủ đề</div>
                </div>
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none text-primary">
                    {b.articleCount} <span className="text-xs font-normal text-muted-foreground">({b.publishedCount} đã đăng)</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">Bài trong sách</div>
                </div>
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none">{nf(b.totalWords)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Tổng từ — đã đăng {nf(b.totalWordsPublished)}
                  </div>
                </div>
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none text-chart-2">≈ {nf(b.estimatedPages)}</div>
                  <div className="text-[11px] text-muted-foreground">Trang sách @{WORDS_PER_PAGE} từ/trang</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">Tiến độ {pct}% đã xuất bản</span>
                <Progress value={pct} className="h-1.5 flex-1" aria-label={`Tiến độ sách: ${pct}%`} />
              </div>

              {/* ── Các chương ── */}
              <section className="space-y-2" aria-label="Các chương của sách">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                    <BookOpen className="size-4 text-primary" aria-hidden /> Các chương ({b.chapterCount})
                  </h3>
                  {editing && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-9 gap-1.5"
                      onClick={() => onAddChapter(b.id)}
                    >
                      <Plus className="size-4" aria-hidden /> Thêm chương
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {editing
                    ? "Đang chỉnh sửa: thêm/xoá/sửa chương, dịch chuyển thứ tự, gán hoặc gỡ bài. Bấm bài để đọc."
                    : "Bấm vào bài để mở trình đọc (như Thư viện — đọc được cả bản VI). Bấm “Chỉnh sửa chương” để gán bài phù hợp vào từng chương."}
                </p>
                <ul className="space-y-2.5">
                  {pageItems.map((ch, i) => (
                    <li key={ch.id} className="relative">
                      {editing && (
                        <span className="absolute -left-1 top-2 flex flex-col gap-0.5" aria-hidden>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-5"
                            disabled={pager.start + i === 0}
                            onClick={() => moveChapter(ch, "up")}
                            aria-label={`Đưa chương ${pager.start + i + 1} lên trên`}
                          >
                            <ArrowUp className="size-3" aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-5"
                            disabled={pager.start + i === b.chapters.length - 1}
                            onClick={() => moveChapter(ch, "down")}
                            aria-label={`Đưa chương ${pager.start + i + 1} xuống dưới`}
                          >
                            <ArrowDown className="size-3" aria-hidden />
                          </Button>
                        </span>
                      )}
                      <div className={cn(editing && "ml-6")}>
                        <ChapterSection
                          bookId={b.id}
                          ch={ch}
                          index={pager.start + i}
                          editing={editing}
                          busy={false}
                          onRead={onRead}
                          onChanged={onChanged}
                          onAssignArticles={onAssignArticles}
                          onEditChapter={onEditChapter}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
              </section>
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Màn chính: GIÁ SÁCH ───────────────────────────────────────────────────
export function ProjectsScreen() {
  const [data, setData] = useState<BooksResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialogBookId, setDialogBookId] = useState<string | null>(null)
  const [readingSlug, setReadingSlug] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [chapterForm, setChapterForm] = useState<{ bookId: string; chapter: BookChapter | null } | null>(null)
  const [assignTo, setAssignTo] = useState<{ bookId: string; chapter: BookChapter } | null>(null)
  // 09/12 — màn BIÊN TẬP SÁCH (TB chỉ thị): null = giá sách · có giá trị = trang
  // biên tập full-page của cuốn sách đó (Lời nói đầu → từng chương → phụ lục).
  const [editBookId, setEditBookId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    // setters qua microtask — tránh setState đồng bộ trong effect (cascading render)
    Promise.resolve()
      .then(() => {
        if (!cancelled) setLoading(true)
      })
      .then(() => api<BooksResponse>("/api/books"))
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

  const books = useMemo(() => data?.books ?? [], [data])
  const pager = usePager(books.length)
  const dialogBook = useMemo(
    () => books.find((b) => b.id === dialogBookId) ?? null,
    [books, dialogBookId],
  )
  const reload = () => setReloadKey((k) => k + 1)

  // Trang biên tập full-page thay cả giá sách (quay lại bằng nút "Giá sách")
  if (editBookId) {
    return <BookEditor bookId={editBookId} onBack={() => setEditBookId(null)} />
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-4">
      {/* ── Giới thiệu module ── */}
      <div className="space-y-1">
        <h2 className="font-serif text-lg font-semibold leading-snug">Dự án — các cuốn sách</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Nơi tập hợp các <strong>dự án có kế hoạch chuyển thành sách</strong> — mỗi sách chia thành
          các <strong>chương chủ đề</strong>, bài viết phù hợp chương nào được cập nhật thẳng vào chương
          đấy. Thống kê tổng từ và số trang sách ước lượng hiển thị ngay; khi tích luỹ đủ sẽ bước vào
          giai đoạn biên tập. Bài viết và đề tài thông thường không nằm ở đây: duyệt tại{" "}
          <em>Hàng chờ duyệt</em>, đọc tại <em>Thư viện</em>.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Không tải được giá sách</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-9 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent transition-colors"
            >
              <RotateCcw className="size-4" aria-hidden /> Thử lại
            </button>
          </AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="grid md:grid-cols-2 gap-4" aria-label="Đang tải danh sách sách">
          {[0, 1].map((i) => (
            <Card key={i} className="p-0 gap-0 overflow-hidden">
              <div className="flex">
                <Skeleton className="w-28 h-40 rounded-none" />
                <div className="flex-1 p-4 space-y-2">
                  <Skeleton className="h-4 w-1/4" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-1.5 w-full" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : books.length === 0 ? (
        <Card className="p-10 gap-2 items-center text-center">
          <BookOpen className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">Chưa có dự án sách nào</p>
          <p className="text-sm text-muted-foreground max-w-md leading-relaxed">
            Module Dự án hiện là nơi tập hợp các dự án có kế hoạch chuyển thành sách. Khi một series/đề tài
            được quy hoạch thành sách, nó sẽ xuất hiện tại đây với đầy đủ các chương.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-4">
            {books.slice(pager.start, pager.end).map((b) => (
              <BookTile
                key={b.id}
                b={b}
                onOpen={() => {
                  setEditing(false)
                  setDialogBookId(b.id)
                }}
                onEdit={() => {
                  setDialogBookId(null)
                  setEditBookId(b.id)
                }}
              />
            ))}
          </div>
          <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
        </>
      )}

      <BookDialog
        book={dialogBook}
        editing={editing}
        onToggleEditing={setEditing}
        onClose={() => setDialogBookId(null)}
        onRead={(slug) => setReadingSlug(slug)}
        onChanged={reload}
        onAssignArticles={(ch) => dialogBook && setAssignTo({ bookId: dialogBook.id, chapter: ch })}
        onEditChapter={(ch) => dialogBook && setChapterForm({ bookId: dialogBook.id, chapter: ch })}
        onAddChapter={(bookId) => setChapterForm({ bookId, chapter: null })}
        onEditBook={(bookId) => {
          setDialogBookId(null)
          setEditBookId(bookId)
        }}
      />
      <AssignArticlesDialog
        bookId={assignTo?.bookId ?? ""}
        chapter={assignTo?.chapter ?? null}
        onClose={() => setAssignTo(null)}
        onChanged={reload}
      />
      {chapterForm && (
        <ChapterFormDialog
          bookId={chapterForm.bookId}
          chapter={chapterForm.chapter}
          onClose={() => setChapterForm(null)}
          onSaved={() => {
            setChapterForm(null)
            reload()
          }}
        />
      )}
      <ReaderDialog
        slug={readingSlug}
        onClose={() => setReadingSlug(null)}
        onSwitch={(s) => setReadingSlug(s)}
      />
    </div>
  )
}
