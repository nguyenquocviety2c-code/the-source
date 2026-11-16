"use client"
// BB 33 · UI-ENRICH-PROGRESS — chia sẻ giữa Dialog "Nghiên cứu bổ sung" và
// thanh tiến độ nền: thứ tự + nhãn các bước enrich (đối chiếu enricher.ts) +
// helper tính tiến độ (% hoàn thành + nhãn bước đang chạy) cho progress bar.
import type { LucideIcon } from "lucide-react"
import {
  ClipboardCheck,
  Database,
  FileImage,
  PenLine,
  ShieldCheck,
  Users,
} from "lucide-react"
import type { EnrichAuditDTO, EnrichStepView } from "@/lib/types"

// 6 bước hiển thị trong dialog (bước enrich:report chỉ dùng nội bộ ở tracker)
export const ENRICH_STEP_META: { name: string; label: string; icon: LucideIcon }[] = [
  { name: "enrich:audit", label: "Kiểm tra bài — số từ · chiều sâu · hấp dẫn · ảnh", icon: ClipboardCheck },
  { name: "enrich:collect", label: "Thu thập nguồn bổ sung từ kho", icon: Database },
  { name: "enrich:rewrite", label: "Viết lại bài theo kế hoạch", icon: PenLine },
  { name: "enrich:illustrate", label: "Sinh ảnh minh hoạ", icon: FileImage },
  { name: "enrich:factcheck", label: "Kiểm chứng trích dẫn (cơ khí)", icon: ShieldCheck },
  { name: "enrich:review", label: "Hội đồng chấm mù chấm lại", icon: Users },
]

export const ENRICH_REPORT_LABEL = "Ghép báo cáo tổng"

const LABELS: Record<string, string> = {
  ...Object.fromEntries(ENRICH_STEP_META.map((m) => [m.name, m.label])),
  "enrich:report": ENRICH_REPORT_LABEL,
}

/** Nhãn ngắn gọn của 1 bước theo tên step machine */
export function enrichStepLabel(name: string): string {
  return LABELS[name] ?? name
}

export type EnrichProgress = {
  /** số bước đã xong (chỉ tính các bước dự kiến sẽ chạy) */
  done: number
  /** tổng số bước dự kiến sẽ chạy (audit + report + các bước audit quyết định) */
  total: number
  /** 0–100 */
  percent: number
  /** nhãn bước đang chạy — null khi chưa bước nào chạy (job vừa tạo) */
  runningLabel: string | null
  /** true khi toàn bộ các bước dự kiến đã xong */
  allDone: boolean
}

/**
 * Tiến độ lượt enrich từ danh sách step của job:
 * · audit chưa xong → tạm coi đầy đủ 7 bước (audit + 5 bước tuỳ + report) —
 *   sau khi audit xong, total co lại đúng các bước audit quyết định sẽ chạy.
 * · bước "skipped" (không cần chạy) không tính vào total.
 */
export function enrichProgress(steps: EnrichStepView[]): EnrichProgress {
  const byName = new Map(steps.map((s) => [s.name, s]))
  const audit = byName.get("enrich:audit")
  const auditOut = (audit?.output ?? null) as EnrichAuditDTO | null

  const planned = new Set<string>(["enrich:audit", "enrich:report"])
  if (audit?.status === "done" && auditOut) {
    if (auditOut.needsRewrite) {
      planned.add("enrich:collect")
      planned.add("enrich:rewrite")
      planned.add("enrich:factcheck")
      planned.add("enrich:review")
    }
    if (auditOut.needsIllustration) planned.add("enrich:illustrate")
  } else {
    // chưa rõ kế hoạch — tạm coi đầy đủ để progress bar không nhảy loạn khi co lại
    for (const m of ENRICH_STEP_META) planned.add(m.name)
  }

  const done = steps.filter((s) => s.status === "done" && planned.has(s.name)).length
  const total = planned.size
  const running = steps.find((s) => s.status === "running")
  return {
    done,
    total,
    percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0,
    runningLabel: running ? enrichStepLabel(running.name) : null,
    allDone: done >= total,
  }
}
