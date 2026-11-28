// Rubric Ban biên tập AI (BB 26.1) — thang 10. Hội đồng (reviewers.ts): từng
// reviewer ≥8 (isPass, sàn đồng thuận) VÀ điểm bài (avg 3 reviewer) PHẢI >8
// — TB 28/11/2026: "điểm trên 8" nghiêm ngặt; avg ≤8 → revision (xác định
// thiếu sót + viết lại + chấm lại), >8 → lên Cổng 2 + tự động dịch VI.
// Điểm liệt (=0 toàn bài): trích dẫn bịa, số liệu bịa, nguồn rút hồi, còn placeholder
import { db } from "./db"

export type RubricCriterion = {
  key: "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "c8"
  title: string
  weight: number // điểm tối đa
  desc: string
}

// 8 tiêu chí — nâng cấp theo benchmark Medium/Blogger + khung 7 bước (BB 26.0):
// quick 1.600–2.200 từ / deep 2.400–3.200; thêm c8 Văn phong; c1 giảm 3→2 (trích dẫn
// đã có fact-checker cơ khí kiểm soát, nhường chỗ cho c8); c3 giữ 2 nhưng mô tả sắc hơn.
export const DEFAULT_RUBRIC: RubricCriterion[] = [
  { key: "c1", title: "Trích dẫn & đối chiếu", weight: 2, desc: "Mỗi claim có trích dẫn thật, đối chiếu được" },
  { key: "c2", title: "Nguồn tươi & không rút hồi", weight: 1, desc: "Nguồn tươi + không bị rút hồi" },
  { key: "c3", title: "Độ sâu phân tích & điểm nhấn", weight: 2, desc: "Nêu rõ vấn đề giải quyết, điểm nhấn chính, cơ chế vì sao, triển vọng mở ra, tính ứng dụng — không chỉ liệt kê" },
  { key: "c4", title: "Cấu trúc, mạch lạc", weight: 1, desc: "Cấu trúc rõ, mạch lạc" },
  { key: "c5", title: "Đúng chuẩn nền tảng đích", weight: 1, desc: "Đúng chuẩn định dạng nền tảng đích" },
  { key: "c6", title: "Không trùng bài cũ", weight: 1, desc: "Không trùng lặp bài cũ (so embedding)" },
  { key: "c7", title: "Disclosure AI + độ dài", weight: 1, desc: "Độ dài theo khung quick 1.600–2.200 / deep 2.400–3.200 từ — chính sách TB 25/11: NGẮN HƠN MỨC TỐI THIỂU là trừ nặng/không chấp nhận; VƯỢT KHUNG MAX KHÔNG trừ chỉ vì vượt (TB chấp nhận dài hơn để bài hoàn chỉnh — chỉ trừ khi phình rỗng: đoạn đệm, lặp, liệt kê vô nghĩa). Bài phải kết thúc trọn vẹn, không đứt giữa câu" },
  { key: "c8", title: "Văn phong & sức hút", weight: 1, desc: "Giọng nhà nghiên cứu giải thích; mở bài nêu được vấn đề thật; câu văn sống, không sáo rỗng, không slop; giữ chân người đọc thông minh" },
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
  // Sàn đồng thuận từng reviewer (BB 26.1 siết 7 → 8). Ngưỡng BÀI VIẾT (avg,
  // quyết định lên Cổng 2 + auto-VI) là >8 nghiêm ngặt — xem reviewers.ts (TB 28/11/2026).
  return total >= 8 && !(fatal && fatal.length > 0)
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
