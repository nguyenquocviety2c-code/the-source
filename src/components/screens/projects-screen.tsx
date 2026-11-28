"use client"
// MÀN: Dự án — GIÁ SÁCH (28/11/2026 · TB chỉ thị): module Dự án giờ là TẬP HỢP
// CÁC DỰ ÁN CÓ KẾ HOẠCH CHUYỂN THÀNH SÁCH. Bấm vào một cuốn sách → xem các
// chương (các bài viết đã tổng hợp để dựng cuốn sách đó); bấm chương có bài →
// mở trình đọc giống Thư viện. Bài viết/đề tài THƯỜNG không nằm ở đây — chúng
// nằm ở Hàng chờ duyệt (Cổng 1/2) và Thư viện.
// Trước đây: màn liệt kê mọi charter (mỗi bài 1 "dự án") — gây nhiễu, đã thay.
import { useEffect, useState } from "react"
import { BookOpen, Languages, RotateCcw } from "lucide-react"
import { api } from "@/lib/api-client"
import { DomainBadge, ScoreBadge, StatusBadge } from "@/components/app/badges"
import { fmtDateVN, relTime } from "@/components/app/format"
import { Pager, usePager } from "@/components/app/pager"
import { ReaderDialog } from "@/components/app/reader-dialog"
import type { BookCard, BookChapter, BooksResponse } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

// ── Thẻ sách trên giá ─────────────────────────────────────────────────────
function BookTile({ b, onOpen }: { b: BookCard; onOpen: () => void }) {
  const pct = b.chapterCount > 0 ? Math.round((b.publishedCount / b.chapterCount) * 100) : 0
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
          // ảnh bìa local tĩnh trong public/ — không cần next/image
          <img
            src={b.coverImage}
            alt={`Bìa sách ${b.title}`}
            className="w-24 sm:w-28 h-32 sm:h-40 object-cover shrink-0"
            loading="lazy"
          />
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
              <span>{b.writtenCount}/{b.chapterCount} chương có bài</span>
              <span>{b.publishedCount} đã xuất bản</span>
            </div>
            <Progress value={pct} className="h-1.5" aria-label={`Tiến độ sách: ${pct}% chương đã xuất bản`} />
            <div className="flex items-center gap-1.5 pt-0.5">
              <DomainBadge domain={b.domain} />
              <Badge variant="outline" className="text-[10px] tabular-nums">{b.chapterCount} chương</Badge>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ── Một dòng chương trong hộp thoại sách ──────────────────────────────────
function ChapterRow({ ch, index, onRead }: { ch: BookChapter; index: number; onRead: (ch: BookChapter) => void }) {
  const readable = !!ch.article
  return (
    <li>
      <button
        type="button"
        disabled={!readable}
        onClick={() => readable && onRead(ch)}
        className={cn(
          "w-full min-h-9 flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
          readable ? "hover:bg-accent" : "opacity-70 cursor-default",
        )}
        aria-label={readable ? `Đọc chương: ${ch.article?.title}` : `Chương chưa có bài: ${ch.title ?? ch.code}`}
      >
        <Badge variant="outline" className="font-mono text-[10px] tabular-nums shrink-0">
          {String(index + 1).padStart(2, "0")}
        </Badge>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-muted-foreground">{ch.code}</span>
            {ch.extraVersions > 0 && (
              <span className="text-[10px] text-muted-foreground">+{ch.extraVersions} phiên bản khác</span>
            )}
          </span>
          <span className="block text-sm font-medium leading-snug line-clamp-1">{ch.title ?? ch.code}</span>
          {ch.article ? (
            <span className="flex flex-wrap items-center gap-1 pt-0.5">
              <StatusBadge status={ch.article.status} className="text-[10px]" />
              {ch.article.avgScore != null && <ScoreBadge score={ch.article.avgScore} />}
              {ch.article.viReady && (
                <Badge variant="outline" className="text-[10px] gap-0.5">
                  <Languages className="size-3" aria-hidden /> VI sẵn sàng
                </Badge>
              )}
            </span>
          ) : (
            <span className="block text-xs text-muted-foreground/80 italic pt-0.5">
              {ch.charterStatus === "pending_gate1"
                ? "Chưa viết — charter đang chờ duyệt ở Cổng 1"
                : ch.charterStatus === "rejected"
                  ? "Charter đã bị từ chối"
                  : "Chưa có bài — pipeline sẽ viết khi đề tài chạy"}
            </span>
          )}
        </span>
        {ch.article && <BookOpen className="size-4 shrink-0 text-muted-foreground/70" aria-hidden />}
      </button>
    </li>
  )
}

// ── Hộp thoại sách: mô tả + danh sách chương (phân trang 10/trang) ────────
function BookDialog({
  book,
  onClose,
  onReadChapter,
}: {
  book: BookCard | null
  onClose: () => void
  onReadChapter: (ch: BookChapter) => void
}) {
  // hook đứng trước mọi return — dialog mở/đóng không làm đổi thứ tự hook
  const pager = usePager(book?.chapters.length ?? 0, book?.id)
  if (!book) return null
  const b = book
  const pageItems = b.chapters.slice(pager.start, pager.end)
  const pct = b.chapterCount > 0 ? Math.round((b.publishedCount / b.chapterCount) * 100) : 0
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl w-[95vw] h-[90vh] gap-0 p-0 flex flex-col overflow-hidden">
        <DialogHeader className="p-4 md:p-4 pb-3 border-b space-y-2 text-left shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="bg-primary text-primary-foreground text-[11px]">Sách</Badge>
            <DomainBadge domain={b.domain} />
            <Badge variant="outline" className="text-[10px] tabular-nums">{b.chapterCount} chương</Badge>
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

              {/* ── Tiến độ ── */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none">{b.chapterCount}</div>
                  <div className="text-[11px] text-muted-foreground">Chương dự kiến</div>
                </div>
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none text-primary">{b.writtenCount}</div>
                  <div className="text-[11px] text-muted-foreground">Chương có bài</div>
                </div>
                <div className="rounded-lg border p-3 space-y-0.5">
                  <div className="text-lg font-bold tabular-nums leading-none text-chart-2">{b.publishedCount}</div>
                  <div className="text-[11px] text-muted-foreground">Đã xuất bản</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">Tiến độ {pct}%</span>
                <Progress value={pct} className="h-1.5 flex-1" aria-label={`Tiến độ sách: ${pct}%`} />
              </div>

              {/* ── Danh sách chương ── */}
              <section className="space-y-2" aria-label="Các chương của sách">
                <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                  <BookOpen className="size-4 text-primary" aria-hidden /> Các chương ({b.chapterCount})
                </h3>
                <ul className="space-y-1.5">
                  {pageItems.map((ch, i) => (
                    <ChapterRow key={ch.projectId} ch={ch} index={pager.start + i} onRead={onReadChapter} />
                  ))}
                </ul>
                <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
                <p className="text-[11px] text-muted-foreground">
                  Bấm vào chương có bài để mở trình đọc (như Thư viện — đọc được cả bản VI).
                </p>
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
  const [dialogBook, setDialogBook] = useState<BookCard | null>(null)
  const [readingSlug, setReadingSlug] = useState<string | null>(null)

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

  const books = data?.books ?? []
  const pager = usePager(books.length)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-4">
      {/* ── Giới thiệu module ── */}
      <div className="space-y-1">
        <h2 className="font-serif text-lg font-semibold leading-snug">Dự án — các cuốn sách</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Nơi tập hợp các <strong>dự án có kế hoạch chuyển thành sách</strong> — bấm vào một cuốn sách để xem
          các bài viết đã tổng hợp thành từng chương. Bài viết và đề tài thông thường không nằm ở đây: duyệt
          tại <em>Hàng chờ duyệt</em>, đọc tại <em>Thư viện</em>.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Không tải được giá sách</AlertTitle>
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
              <BookTile key={b.id} b={b} onOpen={() => setDialogBook(b)} />
            ))}
          </div>
          <Pager page={pager.page} pages={pager.pages} total={pager.total} onPage={pager.setPage} />
        </>
      )}

      <BookDialog
        book={dialogBook}
        onClose={() => setDialogBook(null)}
        onReadChapter={(ch) => {
          if (ch.article) setReadingSlug(ch.article.slug)
        }}
      />
      <ReaderDialog
        slug={readingSlug}
        onClose={() => setReadingSlug(null)}
        onSwitch={(s) => setReadingSlug(s)}
      />
    </div>
  )
}
