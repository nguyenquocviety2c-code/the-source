// Badge + nhãn tiếng Việt dùng chung 6 màn (mục 9.3: UI tiếng Việt)
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { STATUS_LABELS } from "@/lib/labels"

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  citation_checked: "bg-accent text-accent-foreground",
  board_review: "bg-accent text-accent-foreground",
  pending_gate2: "bg-chart-3/20 text-chart-4 border-chart-3/40",
  approved: "bg-primary/10 text-primary border-primary/30",
  scheduled: "bg-primary/10 text-primary border-primary/30",
  published: "bg-chart-2/15 text-chart-2 border-chart-2/40",
  rejected: "bg-destructive/10 text-destructive border-destructive/30",
  revision: "bg-chart-4/15 text-chart-4 border-chart-4/40",
  pending_gate1: "bg-chart-3/20 text-chart-4 border-chart-3/40",
  active: "bg-chart-2/15 text-chart-2 border-chart-2/40",
  in_review: "bg-accent text-accent-foreground",
  delivered: "bg-muted text-muted-foreground",
  archived: "bg-muted text-muted-foreground",
  paused: "bg-muted text-muted-foreground",
  planned: "bg-primary/10 text-primary border-primary/30",
  blocked: "bg-destructive/10 text-destructive border-destructive/30",
  queued: "bg-muted text-muted-foreground",
  running: "bg-chart-3/20 text-chart-4 border-chart-3/40 animate-pulse",
  done: "bg-chart-2/15 text-chart-2 border-chart-2/40",
  failed: "bg-destructive/10 text-destructive border-destructive/30",
  skipped: "bg-muted text-muted-foreground",
  pending: "bg-chart-3/20 text-chart-4 border-chart-3/40",
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const label = STATUS_LABELS[status] ?? status
  return (
    <Badge variant="outline" className={cn("font-medium", STATUS_TONE[status] ?? "bg-muted text-muted-foreground", className)}>
      {label}
    </Badge>
  )
}

export function DomainBadge({ domain, className }: { domain: string; className?: string }) {
  const labels: Record<string, string> = { formal: "Hình thức", life: "Sự sống", social: "Xã hội", applied: "Ứng dụng" }
  return (
    <Badge variant="outline" className={cn("border-primary/30 text-primary", className)}>
      {labels[domain] ?? domain}
    </Badge>
  )
}

export function TierBadge({ tier, className }: { tier: string; className?: string }) {
  const labels: Record<string, string> = { quick: "Nhanh", deep: "Sâu", series: "Series", book_chapter: "Chương sách" }
  return (
    <Badge variant="outline" className={cn("bg-paper border-border text-foreground", className)}>
      {labels[tier] ?? tier}
    </Badge>
  )
}

export function PlatformBadge({ platform, className }: { platform: string; className?: string }) {
  const labels: Record<string, string> = { medium: "Medium (EN)", blogger: "Blogger (VN)" }
  return (
    <Badge variant="outline" className={cn("border-border text-muted-foreground", className)}>
      {labels[platform] ?? platform}
    </Badge>
  )
}

export function ScoreBadge({ score, total = 10, className }: { score: number; total?: number; className?: string }) {
  // TB 28/11/2026: ngưỡng đạt của bài = TRÊN 8 (>8) — xanh khi vượt 8, vàng khi gần, đỏ khi thấp
  const tone =
    score > 8
      ? "text-chart-2 border-chart-2/40 bg-chart-2/10"
      : score >= 6
        ? "text-chart-4 border-chart-4/40 bg-chart-4/10"
        : "text-destructive border-destructive/30 bg-destructive/10"
  return (
    <Badge variant="outline" className={cn("tabular-nums font-semibold", tone, className)}>
      {score.toFixed(2).replace(/\.?0+$/, "")}/{total}
    </Badge>
  )
}

export function LangBadge({ lang, className }: { lang: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("bg-paper text-muted-foreground uppercase", className)}>
      {lang === "vi" ? "VI" : lang === "en" ? "EN" : lang}
    </Badge>
  )
}
