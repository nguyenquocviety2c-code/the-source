"use client"
// TRÌNH ĐỌC MỤC DÀI THEO TRANG SÁCH (TB chỉ thị 10/12 — fix "cách chia trang
// hơi không ổn"): chương biên tập trọn (~5–8k từ) trước hiển thị 1 khối cuộn
// dài vô tận; nay chia thành TRANG ≈300 từ (quy ước WORDS_PER_PAGE) kèm mục
// lục con theo heading của mục — bấm heading nhảy thẳng trang chứa nó.
//
// Nguyên tắc chia:
//   · theo RANH GIỚI ĐOẠN markdown (tách bằng dòng trống) — không cắt giữa
//     câu/đoạn/bảng; trang dồn từ vượt 300 thì khối KẾ TIẾP mở trang mới
//   · heading ##/### không đứng MỒ CÔI cuối trang — chuyển sang trang kế
//   · mục ngắn (≤1 trang tính được) → hiển thị Reader thường, không pager
import { useEffect, useMemo, useRef, useState } from "react"
import { ListTree } from "lucide-react"
import { Reader } from "@/components/app/reader"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { WORDS_PER_PAGE } from "@/lib/types"
import { cn } from "@/lib/utils"

type HeadingRef = { level: 2 | 3; text: string; page: number }

type Split = {
  pages: string[] // markdown từng trang (ghép lại các khối)
  wordsPerPage: number[]
  headings: HeadingRef[]
}

function splitIntoPages(md: string, limit = WORDS_PER_PAGE): Split {
  // khối hoá theo dòng trống — giữ nguyên từng khối (đoạn/heading/bảng GFM)
  type Block = { text: string; words: number; heading: { level: 2 | 3; text: string } | null }
  const blocks: Block[] = []
  for (const raw of md.split(/\n{2,}/)) {
    const t = raw.trim()
    if (!t) continue
    const first = t.split("\n", 1)[0] ?? ""
    const hm = first.match(/^###?\s+(.+)$/) // chỉ lấy ## và ###
    blocks.push({
      text: t,
      words: (t.match(/\S+/g) || []).length,
      heading: hm ? { level: first.startsWith("###") ? 3 : 2, text: hm[1].trim() } : null,
    })
  }
  if (blocks.length === 0) return { pages: [md], wordsPerPage: [(md.match(/\S+/g) || []).length], headings: [] }

  // dồn khối thành trang ~limit từ
  const groups: Block[][] = []
  let cur: Block[] = []
  let curWords = 0
  for (const b of blocks) {
    if (curWords > 0 && curWords + b.words > limit) {
      groups.push(cur)
      cur = []
      curWords = 0
    }
    cur.push(b)
    curWords += b.words
  }
  if (cur.length) groups.push(cur)

  // chống mồ côi: heading là khối CUỐI của một trang (không phải trang cuối) →
  // chuyển sang mở trang kế để tiêu đề luôn dính nội dung theo sau
  for (let i = 0; i < groups.length - 1; i++) {
    const g = groups[i]
    while (g.length > 1 && g[g.length - 1].heading) {
      groups[i + 1].unshift(g.pop()!)
    }
  }

  const pages = groups.map((g) => g.map((b) => b.text).join("\n\n"))
  const wordsPerPage = groups.map((g) => g.reduce((s, b) => s + b.words, 0))
  const headings: HeadingRef[] = []
  groups.forEach((g, pi) => {
    for (const b of g) if (b.heading) headings.push({ ...b.heading, page: pi })
  })
  return { pages, wordsPerPage, headings }
}

// cửa sổ số trang hiển thị quanh trang hiện tại (tái dụng mẫu pager.tsx)
function pageWindow(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const keep = new Set<number>([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const res: (number | "…")[] = []
  let prev = 0
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - prev > 1) res.push("…")
    res.push(n)
    prev = n
  }
  return res
}

/**
 * Trình đọc theo trang cho MỤC DÀI của bản thảo (chương biên tập trọn, bài gốc,
 * References/Appendix…). Mục ≤1 trang → tự xuống cấp thành `<Reader>` thường.
 * Caller đặt `key` = section key để đổi mục → component remount → về trang 1.
 */
export function ChapterPager({ contentMd, className }: { contentMd: string; className?: string }) {
  const { pages, wordsPerPage, headings } = useMemo(() => splitIntoPages(contentMd), [contentMd])
  const [page, setPage] = useState(0) // 0-based
  const topRef = useRef<HTMLDivElement>(null)
  const total = pages.length

  // lật trang → cuộn nhẹ về đầu phần đọc (nội dung thay tại chỗ, không cuộn xa)
  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [page])

  if (total <= 1) return <Reader contentMd={contentMd} className={className} />

  const go = (p: number) => {
    if (p >= 1 && p <= total && p !== page + 1) setPage(p - 1)
  }
  const nav = (p: number) => (e: React.MouseEvent) => {
    e.preventDefault()
    go(p)
  }
  const showToc = headings.length >= 3

  return (
    <div ref={topRef} className={cn("space-y-3", className)}>
      {/* mục lục con theo heading của mục — bấm nhảy trang chứa heading */}
      {showToc && (
        <div className="rounded-xl border bg-muted/20 p-2.5 space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
            <ListTree className="size-3.5 shrink-0" aria-hidden />
            Mục lục mục này — {total} trang ≈ {WORDS_PER_PAGE} từ/trang
          </p>
          <div className="flex flex-wrap gap-1">
            {headings.map((h, i) => (
              <button
                key={`${h.page}-${i}`}
                type="button"
                onClick={() => setPage(h.page)}
                title={`${h.text} — trang ${h.page + 1}`}
                className={cn(
                  "max-w-[260px] truncate rounded-full border px-2 py-0.5 text-[11px] transition-colors hover:bg-accent",
                  h.level === 3 && "pl-4",
                  h.page === page
                    ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {h.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* nội dung trang hiện tại */}
      <Reader contentMd={pages[page]} />

      {/* điều hướng lật trang */}
      <nav className="flex flex-col items-center gap-1 pt-1" aria-label="Phân trang nội dung mục">
        <p className="text-[11px] text-muted-foreground tabular-nums">
          Trang {page + 1}/{total} · {wordsPerPage[page]} từ trên trang này
        </p>
        <Pagination className="justify-center">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                aria-label="Trang trước"
                aria-disabled={page <= 0}
                className={page <= 0 ? "pointer-events-none opacity-50" : undefined}
                onClick={nav(page)}
              >
                Trước
              </PaginationPrevious>
            </PaginationItem>
            {pageWindow(page + 1, total).map((n, i) =>
              n === "…" ? (
                <PaginationItem key={`ellipsis-${i}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={n}>
                  <PaginationLink
                    href="#"
                    isActive={n === page + 1}
                    aria-label={`Trang ${n}`}
                    aria-current={n === page + 1 ? "page" : undefined}
                    onClick={nav(n)}
                  >
                    {n}
                  </PaginationLink>
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <PaginationNext
                href="#"
                aria-label="Trang sau"
                aria-disabled={page >= total - 1}
                className={page >= total - 1 ? "pointer-events-none opacity-50" : undefined}
                onClick={nav(page + 2)}
              >
                Sau
              </PaginationNext>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </nav>
    </div>
  )
}
