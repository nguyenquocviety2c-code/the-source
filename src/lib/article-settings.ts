// CÀI ĐẶT RIÊNG TỪNG BÀI (BB 27) — parse + chuẩn hoá + đọc hiệu dụng cho Writer.
// Dùng chung: /api/gates (prefill dialog), /api/articles/[id]/settings (lưu),
// pipeline revision-rewrite (Writer tôn trọng spec của TB).
import { lengthSpecOf, type LengthOverride } from "./standards"

// Dạng THÔ lưu trong Article.settings (Json) — null = TB chưa từng lưu
export type StoredArticleSettings = {
  savedAt: string
  lengthMin: number | null
  lengthMax: number | null
  questions: string[]
  angles: string[]
  notes: string
}

export function parseArticleSettings(raw: unknown): StoredArticleSettings | null {
  if (!raw || typeof raw !== "object") return null
  const o = raw as Record<string, unknown>
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, 500)) : []
  return {
    savedAt: typeof o.savedAt === "string" ? o.savedAt : new Date(0).toISOString(),
    lengthMin: typeof o.lengthMin === "number" && Number.isFinite(o.lengthMin) ? Math.round(o.lengthMin) : null,
    lengthMax: typeof o.lengthMax === "number" && Number.isFinite(o.lengthMax) ? Math.round(o.lengthMax) : null,
    questions: strArr(o.questions),
    angles: strArr(o.angles),
    notes: typeof o.notes === "string" ? o.notes.slice(0, 4000) : "",
  }
}

// Heading các section (##) của bài — prefill cho "Ý/vấn đề khai thác" trong dialog
export function sectionAngles(contentMd: string | null | undefined): string[] {
  if (!contentMd) return []
  const skip = /^(references?|ai disclosure|research appendix|nền tảng nghiên cứu|sources?|appendix)\b/i
  return contentMd
    .split("\n")
    .map((l) => l.match(/^##\s+(.+?)\s*$/)?.[1])
    .filter((h): h is string => !!h && !skip.test(h))
    .slice(0, 12)
}

// Chuẩn hoá cho UI: đã lưu thì dùng đúng như TB lưu (list rỗng = TB đã xoá sạch);
// chưa lưu thì prefill mặc định tier + câu hỏi charter + heading section.
export function normalizeSettingsForUi(
  raw: unknown,
  fallback: { tier: string; researchQuestions: { q: string }[]; contentMd: string | null },
): StoredArticleSettings {
  const saved = parseArticleSettings(raw)
  if (saved) {
    const spec = lengthSpecOf(fallback.tier)
    return {
      ...saved,
      lengthMin: saved.lengthMin ?? spec.min,
      lengthMax: saved.lengthMax ?? spec.max,
    }
  }
  const spec = lengthSpecOf(fallback.tier)
  return {
    savedAt: "",
    lengthMin: spec.min,
    lengthMax: spec.max,
    questions: (fallback.researchQuestions || []).map((r) => r.q).filter(Boolean),
    angles: sectionAngles(fallback.contentMd),
    notes: "",
  }
}

// Đọc HIỆU DỤNG cho Writer khi viết lại bài revision:
//  - lengthOverride chỉ bật khi TB đặt cả min & max
//  - questions/angles/notes rỗng → Writer dùng charter/bình thường
export function effectiveWriterSettings(raw: unknown): {
  lengthOverride: LengthOverride | null
  questions: string[]
  angles: string[]
  notes: string
} {
  const saved = parseArticleSettings(raw)
  if (!saved) return { lengthOverride: null, questions: [], angles: [], notes: "" }
  const lengthOverride =
    saved.lengthMin && saved.lengthMax && saved.lengthMax >= saved.lengthMin && saved.lengthMin >= 300
      ? { min: saved.lengthMin, max: saved.lengthMax }
      : null
  return { lengthOverride, questions: saved.questions, angles: saved.angles, notes: saved.notes }
}
