import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ── YEAR-OF PUBLICATION (safe) ─────────────────────────────────────────────
// Step machine resumes return cached JSON outputs: the Date of the source turns into an ISO string
// → `pubDate?.getUTCFullYear` crashes (error 15:34 — draft_en failed across all 5 projects).
// This helper accepts Date | string | number | null → "2026" | "?".
export function pubYear(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return String(v.getUTCFullYear())
  if (typeof v === "string") {
    const m = v.match(/(\d{4})/)
    return m ? m[1] : "?"
  }
  if (typeof v === "number" && Number.isFinite(v)) return String(v)
  return "?"
}
