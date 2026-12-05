"use client"
// PHÂN TRANG 10 MỤC/TRANG — dùng chung mọi màn (chỉ thị TB 28/11/2026: "số bài
// viết tối đa hiển thị ở mỗi tab cố định là 10; ít hơn 10 thì hiện hết, nhiều
// hơn 10 thì chuyển trang"). UI tái dùng component shadcn Pagination.
import { useCallback, useState } from "react"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

export const PAGE_SIZE = 10

/**
 * Hook phân trang client-side. `total` = tổng số mục của danh sách đang hiển thị.
 * - `resetKey` đổi (vd TB đổi bộ lọc) → coi như về trang 1 (đối chiếu key cũ trong
 *   state — không cần effect, theo mẫu "adjust state during render" của React).
 * - danh sách ngắn lại (vd phán quyết bớt mục) → trang hiển thị tự kẹp về trang
 *   cuối hợp lệ (derived, không setState).
 * - `start`/`end` là chỉ số slice() cho trang hiện tại.
 */
export function usePager(total: number, resetKey?: string) {
  const [state, setState] = useState({ page: 1, key: resetKey })
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  // key đổi giữa các lần render → trang cũ vô hiệu, dùng trang 1
  const rawPage = state.key === resetKey ? state.page : 1
  const page = Math.min(rawPage, pages)
  const setPage = useCallback(
    (p: number) => setState({ page: p, key: resetKey }),
    [resetKey],
  )
  const start = (page - 1) * PAGE_SIZE
  return { page, pages, total, start, end: start + PAGE_SIZE, setPage }
}

// Số trang hiển thị dạng cửa sổ quanh trang hiện tại + hai đầu, "…" cho khoảng trống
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

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  const from = (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)
  const go = (p: number) => {
    if (p >= 1 && p <= pages && p !== page) onPage(p)
  }
  const nav = (p: number) => (e: React.MouseEvent) => {
    e.preventDefault()
    go(p)
  }
  return (
    <nav className="flex flex-col items-center gap-1 pt-1" aria-label="Phân trang danh sách">
      <p className="text-[11px] text-muted-foreground tabular-nums">
        Hiển thị {from}–{to} / {total}
      </p>
      <Pagination className="justify-center">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              aria-label="Trang trước"
              aria-disabled={page <= 1}
              className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
              onClick={nav(page - 1)}
            >
              Trước
            </PaginationPrevious>
          </PaginationItem>
          {pageWindow(page, pages).map((n, i) =>
            n === "…" ? (
              <PaginationItem key={`ellipsis-${i}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={n}>
                <PaginationLink
                  href="#"
                  isActive={n === page}
                  aria-label={`Trang ${n}`}
                  aria-current={n === page ? "page" : undefined}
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
              aria-disabled={page >= pages}
              className={page >= pages ? "pointer-events-none opacity-50" : undefined}
              onClick={nav(page + 1)}
            >
              Sau
            </PaginationNext>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </nav>
  )
}
