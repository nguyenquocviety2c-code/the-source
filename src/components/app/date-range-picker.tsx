"use client"
// BỘ CHỌN KHOẢNG NGÀY (BB 9.2 ⭐) — gộp "từ ngày – đến ngày" thành 1 nút duy nhất:
//  - bấm nút → popover hiện 2 bảng lịch liền kề (tháng hiện tại + tháng sau)
//  - lần bấm 1 = ngày bắt đầu · lần bấm 2 = ngày kết thúc → khoảng giữa 2 lần bấm
//  - double-click 1 ngày = chọn đúng ngày đó (khoảng 1 ngày)
//  - bấm ngày kết thúc sớm hơn ngày bắt đầu → tự hoán đổi
//  - "Xoá" bỏ lọc ngày; đóng popover khi chọn chưa xong → giữ khoảng cũ (không áp)
import { useRef, useState } from "react"
import { CalendarIcon, X } from "lucide-react"
import { addMonths, subMonths } from "date-fns"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { fmtDateInputVN } from "@/components/app/format"

type Day = Date | null
/** Bản nháp chọn: from = ngày bắt đầu, to = null nghĩa là đang chờ bấm lần 2 */
type Draft = { from: Day; to: Day }

function parseDay(s: string): Day {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function fmtDayVN(d: Day): string {
  return d ? d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"
}

function monthOf(d: Day): Date {
  const base = d ?? new Date()
  return new Date(base.getFullYear(), base.getMonth(), 1)
}

export function DateRangePicker({
  from,
  to,
  onChange,
  className,
}: {
  from: string
  to: string
  onChange: (range: { from: string; to: string }) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => monthOf(parseDay(from)))
  const [draft, setDraft] = useState<Draft>(() => ({ from: parseDay(from), to: parseDay(to) }))
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Mở popover → nạp khoảng hiện tại vào bản nháp + xem tháng của ngày bắt đầu.
  // Đóng popover (Esc / bấm ngoài) → bản nháp chưa hoàn tất bị bỏ, giữ khoảng cũ.
  function handleOpenChange(next: boolean) {
    if (next) {
      setDraft({ from: parseDay(from), to: parseDay(to) })
      setMonth(monthOf(parseDay(from)))
    } else if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    setOpen(next)
  }

  // đóng có hoãn — để double-click (cú thứ 2) kịp huỷ và ghi đè thành 1 ngày
  function closeSoon() {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      setOpen(false)
    }, 320)
  }

  function commit(a: Day, b: Day) {
    if (!a || !b) return
    onChange({ from: fmtDateInputVN(a), to: fmtDateInputVN(b) })
  }

  function handleDayClick(day: Day, detail: number) {
    if (!day) return
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    // double-click → đúng 1 ngày
    if (detail >= 2) {
      setDraft({ from: day, to: day })
      commit(day, day)
      setOpen(false)
      return
    }
    const { from: f, to: t } = draft
    if (!f || t) {
      // lần bấm 1 — bắt đầu khoảng mới (khoảng cũ tạm gác, chỉ áp khi bấm lần 2)
      setDraft({ from: day, to: null })
      return
    }
    // lần bấm 2 — hoàn tất khoảng (tự hoán đổi nếu bấm ngược; cùng ngày = 1 ngày)
    const [a, b] = day < f ? [day, f] : [f, day]
    setDraft({ from: a, to: b })
    commit(a, b)
    closeSoon()
  }

  const endOfToday = (() => {
    const d = new Date()
    d.setHours(23, 59, 59, 999)
    return d
  })()

  const pickingEnd = !!draft.from && !draft.to
  const fromD = parseDay(from)
  const toD = parseDay(to)
  const label =
    !fromD && !toD
      ? "Chọn khoảng ngày"
      : fromD && toD
        ? from === to
          ? fmtDayVN(fromD)
          : `${fmtDayVN(fromD)} – ${fmtDayVN(toD)}`
        : fmtDayVN(fromD ?? toD)

  const shared = {
    mode: "range" as const,
    selected: draft.from ? { from: draft.from, ...(draft.to ? { to: draft.to } : {}) } : undefined,
    onSelect: (_r: unknown, day: Day, _m: unknown, e: unknown) =>
      handleDayClick(day ?? null, (e as { detail?: number } | undefined)?.detail ?? 1),
    disabled: { after: endOfToday },
    showOutsideDays: false,
    className: "border-0 p-0",
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={label === "Chọn khoảng ngày" ? "Chọn khoảng ngày lọc" : `Khoảng ngày đang lọc: ${label}`}
          className={cn("h-9 sm:h-8 w-auto min-w-[200px] justify-start gap-1.5 font-normal", className)}
        >
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn("truncate", !from && !to && "text-muted-foreground")}>{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3 gap-2 flex flex-col">
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-xs text-muted-foreground" role="status">
            {pickingEnd
              ? `Đã chọn ${fmtDayVN(draft.from)} — bấm chọn ngày kết thúc (double-click = chỉ 1 ngày)`
              : "Bấm chọn ngày bắt đầu, rồi bấm ngày kết thúc"}
          </p>
          {(from || to) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                onChange({ from: "", to: "" })
                setDraft({ from: null, to: null })
                setOpen(false)
              }}
            >
              <X className="size-3.5" aria-hidden />
              Xoá
            </Button>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-1 sm:gap-2">
          <Calendar
            {...shared}
            month={month}
            onMonthChange={(m) => setMonth(m)}
            aria-label="Bảng lịch tháng thứ nhất"
          />
          <Calendar
            {...shared}
            month={addMonths(month, 1)}
            onMonthChange={(m) => setMonth(subMonths(m, 1))}
            aria-label="Bảng lịch tháng thứ hai"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
