"use client"
// DIALOG DỰ ÁN (29/11/2026 · TB chỉ thị) — mở từ nút "Dự án" trên thẻ charter
// Cổng 1 (cùng hàng với Cài đặt / Duyệt / Yêu cầu sửa / Từ chối). TB chọn đề tài
// này sẽ được đưa vào DỰ ÁN SÁCH nào (+ chương, tuỳ chọn):
//   · Chọn sách + chương cụ thể → bài của đề tài khi duyệt Cổng 2 vào đúng chương
//   · Chọn sách + "Tự động chọn chương" → agent tự chọn chương khớp chủ đề khi
//     duyệt Cổng 2 (book-assignment.ts — LLM, fallback khớp từ khoá)
//   · "Không gán vào sách" → gỡ gán, đề tài trở lại bài thường
// Danh sách sách + chương lấy từ GET /api/books (giá sách — chỉ sách đang hoạt động).
import { useEffect, useMemo, useState } from "react"
import { api, apiPost } from "@/lib/api-client"
import { LoaderCircle, BookMarked, Bot, ListOrdered, Library } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { fmtNumber } from "@/components/app/format"
import type { BookCard, BooksResponse, CharterCard } from "@/lib/types"

export type CharterBookAssignment = {
  book: { id: string; title: string } | null
  chapter: { id: string; title: string } | null
}

export function CharterProjectDialog({
  charter,
  onOpenChange,
  onSaved,
}: {
  charter: CharterCard | null
  onOpenChange: (open: boolean) => void
  // Cha cập nhật thẻ charter trong state gates (không refetch /api/gates)
  onSaved: (projectId: string, assignment: CharterBookAssignment) => void
}) {
  const [books, setBooks] = useState<BookCard[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  // undefined = chưa chọn gì (giữ nguyên) — chọn xong là string | null
  const [bookId, setBookId] = useState<string | null | undefined>(undefined)
  const [chapterId, setChapterId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Mở dialog (charter đổi từ null → thẻ) → tải giá sách + prefill gán hiện tại
  useEffect(() => {
    if (!charter) return
    setLoadError(null)
    setSaveError(null)
    setBookId(charter.book?.id ?? null)
    setChapterId(charter.chapter?.id ?? null)
    let alive = true
    api<BooksResponse>("/api/books")
      .then((res) => {
        if (alive) setBooks(res.books)
      })
      .catch((e) => {
        if (alive) setLoadError((e as Error).message)
      })
    return () => {
      alive = false
    }
  }, [charter, reloadTick])

  // Đổi sách → reset chương (không cho giữ chương của sách khác)
  function chooseBook(id: string | null) {
    setBookId(id)
    setChapterId(null)
    setSaveError(null)
  }

  const selectedBook = useMemo(() => books?.find((b) => b.id === bookId) ?? null, [books, bookId])

  async function save() {
    if (!charter || bookId === undefined) return
    setSaving(true)
    setSaveError(null)
    try {
      const res = await apiPost<CharterBookAssignment & { ok: boolean }>(
        `/api/projects/${charter.projectId}/book`,
        { bookId, chapterId },
      )
      onSaved(charter.projectId, { book: res.book, chapter: res.chapter })
      onOpenChange(false)
    } catch (e) {
      setSaveError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={charter !== null} onOpenChange={(o) => (!o && !saving ? onOpenChange(false) : undefined)}>
      <DialogContent className="max-w-lg max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Library className="size-4" aria-hidden />
            Dự án sách — {charter?.code}
          </DialogTitle>
          <DialogDescription>
            Chọn cuốn sách đề tài này phục vụ. Bài viết của đề tài khi duyệt Cổng 2 sẽ tự động được thêm vào chương cần
            thiết của cuốn sách đã chọn.
          </DialogDescription>
        </DialogHeader>

        {loadError ? (
          <div className="space-y-2" role="alert">
            <p className="text-sm text-destructive">Không tải được giá sách: {loadError}</p>
            <Button variant="outline" size="sm" onClick={() => setReloadTick((t) => t + 1)}>
              Thử lại
            </Button>
          </div>
        ) : books === null ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            Đang tải giá sách…
          </div>
        ) : (
          <div className="space-y-4">
            {/* ── Chọn cuốn sách ── */}
            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cuốn sách</h4>
              <div className="space-y-2" role="radiogroup" aria-label="Chọn cuốn sách">
                <button
                  type="button"
                  role="radio"
                  aria-checked={bookId === null}
                  onClick={() => chooseBook(null)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                    bookId === null ? "border-primary bg-accent/60" : "bg-card hover:bg-accent/40",
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Library className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">Không gán vào sách</span>
                    <span className="block text-xs text-muted-foreground">Đề tài bình thường — bài đăng độc lập, không nằm trong module Dự án</span>
                  </span>
                </button>
                {books.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={bookId === b.id}
                    onClick={() => chooseBook(b.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      bookId === b.id ? "border-primary bg-accent/60" : "bg-card hover:bg-accent/40",
                    )}
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                      <BookMarked className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{b.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {b.chapterCount} chương · {fmtNumber(b.articleCount)} bài đã gán
                        {b.subtitle ? ` · ${b.subtitle}` : ""}
                      </span>
                    </span>
                  </button>
                ))}
                {books.length === 0 && (
                  <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                    Chưa có dự án sách nào trong module Dự án.
                  </p>
                )}
              </div>
            </section>

            {/* ── Chọn chương (chỉ khi đã chọn sách có chương) ── */}
            {selectedBook && selectedBook.chapters.length > 0 && (
              <section className="space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Chương — để trống để agent tự chọn
                </h4>
                <div className="space-y-2" role="radiogroup" aria-label="Chọn chương của sách">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={chapterId === null}
                    onClick={() => setChapterId(null)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors",
                      chapterId === null ? "border-primary bg-accent/60" : "bg-card hover:bg-accent/40",
                    )}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                      <Bot className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">Tự động chọn chương phù hợp</span>
                      <span className="block text-xs text-muted-foreground">
                        Khi duyệt Cổng 2, agent đọc nội dung bài và chọn chương khớp chủ đề nhất
                      </span>
                    </span>
                  </button>
                  {selectedBook.chapters.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={chapterId === c.id}
                      onClick={() => setChapterId(c.id)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors",
                        chapterId === c.id ? "border-primary bg-accent/60" : "bg-card hover:bg-accent/40",
                      )}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                        <ListOrdered className="size-3.5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {c.order > 0 ? `Chương ${c.order}: ` : ""}
                          {c.title}
                        </span>
                        {c.description && <span className="block truncate text-xs text-muted-foreground">{c.description}</span>}
                        <span className="block text-xs text-muted-foreground/80">{c.articles.length} bài đã nằm trong chương</span>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground/80">
                  Đổi ý sau này được: mở lại dialog này hoặc gán/dời bài trực tiếp trong module Dự án.
                </p>
              </section>
            )}
            {selectedBook && selectedBook.chapters.length === 0 && (
              <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                Sách này chưa có chương nào — tạo chương trong module Dự án. Bài vẫn sẽ được ghi nhận thuộc sách khi duyệt
                Cổng 2 (gán tay vào chương sau).
              </p>
            )}
            {saveError && <p className="text-xs text-destructive" role="alert">{saveError}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={() => void save()} disabled={saving || bookId === undefined || books === null}>
            {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <BookMarked className="size-4" aria-hidden />}
            {bookId === undefined || bookId === null ? "Lưu (bỏ gán)" : "Lưu gán sách"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
