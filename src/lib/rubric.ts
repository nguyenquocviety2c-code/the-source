// Rubric Ban biên tập AI (BB 5.2) — thang 10, ≥7 mới lên Cổng 2
// Điểm liệt (=0 toàn bài): trích dẫn bịa, số liệu bịa, nguồn rút hồi, còn placeholder
import { db } from "./db"

export type RubricCriterion = {
  key: "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7"
  title: string
  weight: number // điểm tối đa
  desc: string
}

export const DEFAULT_RUBRIC: RubricCriterion[] = [
  { key: "c1", title: "Trích dẫn & đối chiếu", weight: 3, desc: "Mỗi claim có trích dẫn thật, đối chiếu được" },
  { key: "c2", title: "Nguồn tươi & không rút hồi", weight: 1, desc: "Nguồn tươi + không bị rút hồi" },
  { key: "c3", title: "Độ sâu & giá trị thực nghiệm", weight: 2, desc: "Cân bằng, nêu dataset/metric, câu hỏi mở kiểm chứng được" },
  { key: "c4", title: "Cấu trúc, mạch lạc", weight: 1, desc: "Cấu trúc rõ, mạch lạc" },
  { key: "c5", title: "Đúng chuẩn nền tảng đích", weight: 1, desc: "Đúng chuẩn định dạng nền tảng đích" },
  { key: "c6", title: "Không trùng bài cũ", weight: 1, desc: "Không trùng lặp bài cũ (so embedding)" },
  { key: "c7", title: "Disclosure AI + độ dài", weight: 1, desc: "Disclosure AI + độ dài hợp lý" },
]

export type RubricScores = Record<string, number> & { fatal?: string[] }

export function totalWeight(rubric: RubricCriterion[]): number {
  return rubric.reduce((s, c) => s + c.weight, 0)
}

// mỗi tiêu chí chấm trong [0..trọng số], tổng trực tiếp (bài học 22.2 #4: tránh double-weighting)
export function computeTotal(scores: RubricScores, rubric: RubricCriterion[]): number {
  let sum = 0
  for (const c of rubric) {
    const v = Number((scores as Record<string, unknown>)[c.key] ?? 0)
    if (!Number.isFinite(v)) continue
    sum += Math.max(0, Math.min(c.weight, v))
  }
  const fatal = scores.fatal ?? []
  if (fatal.length > 0) return 0 // điểm liệt
  return Math.round(sum * 100) / 100
}

export function isPass(total: number, fatal: string[] | undefined): boolean {
  return total >= 7 && !(fatal && fatal.length > 0)
}

// Trọng số lưu trong profiles.settings.rubric (hiệu chỉnh theo phán quyết TB — 7 hình thức học)
export async function loadRubric(): Promise<RubricCriterion[]> {
  try {
    const profile = await db.profile.findFirst()
    const custom = (profile?.settings as Record<string, unknown>)?.rubric as RubricCriterion[] | undefined
    if (Array.isArray(custom) && custom.length === DEFAULT_RUBRIC.length) {
      return custom.map((c, i) => ({ ...DEFAULT_RUBRIC[i], title: c.title, desc: c.desc, weight: Math.max(1, Number(c.weight) || DEFAULT_RUBRIC[i].weight) }))
    }
  } catch {
    // ignore — fallback default
  }
  return DEFAULT_RUBRIC
}

export async function saveRubricWeights(weights: Record<string, number>): Promise<RubricCriterion[]> {
  const rubric = DEFAULT_RUBRIC.map((c) => ({ ...c, weight: Math.max(1, Math.min(5, Number(weights[c.key]) || c.weight)) }))
  const profile = await db.profile.findFirst()
  if (profile) {
    await db.profile.update({
      where: { id: profile.id },
      data: { settings: { ...((profile.settings as Record<string, unknown>) ?? {}), rubric } },
    })
  }
  return rubric
}
