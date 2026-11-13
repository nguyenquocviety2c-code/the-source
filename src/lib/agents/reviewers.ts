// BAN BIÊN TẬP AI (BB 5.2, nâng cấp 26.1) — 3 reviewer ĐỘC LẬP, CHẤM MÙ
// "agent chấm ≠ agent viết" bảo đảm bằng CONTEXT CÁCH LY (BB 3.13):
// mỗi reviewer chạy context riêng, chỉ thấy bài + rubric — không thấy Writer, không thấy nhau.
// BB 26.1: mỗi reviewer gánh 1 mũi của khung 7 bước (câu hỏi → khai thác → phân tích/điểm nhấn → văn phong) + ngưỡng ≥8.
import { db } from "../db"
import { Prisma } from "@prisma/client"
import { loadRubric, computeTotal, isPass, totalWeight, type RubricCriterion, type RubricScores } from "../rubric"
import { checkLength, hasVietnamese, type LengthOverride } from "../standards"
import { effectiveWriterSettings } from "../article-settings"
import { llmJson, logAgentRun } from "./llm"
import { uuidv4 } from "../ids"

export type ReviewResult = {
  reviewer: "R1" | "R2" | "R3"
  scores: RubricScores
  total: number
  verdict: boolean
  notes: string
}

const ROLE_CHARTERS: Record<"R1" | "R2" | "R3", { name: string; duty: string }> = {
  R1: {
    name: "Reviewer 1 — Sự thực & trích dẫn",
    duty:
      "Bạn là R1, biên tập viên kiểm tra SỰ THỰC & TRÍCH DẪN: mọi claim có trích dẫn thật, đối chiếu được, DOI hợp lệ, không rút hồi. Bạn soi từng câu tuyên bố, không tha thứ trích dẫn bịa.",
  },
  R2: {
    name: "Reviewer 2 — Chuyên gia khối",
    duty:
      "Bạn là R2, chuyên gia domain ML × Xã hội. Soi ĐỘ SÂU PHÂN TÍCH theo khung: bài có nêu rõ VẤN ĐỀ được giải quyết là gì không? Có ĐIỂM NHẤN (key findings) được phân tích cơ chế vì sao, chứ không chỉ liệt kê? Có đối chiếu nhiều góc nhìn, nêu điểm bất đồng? Có nêu TRIỂN VỌNG mở ra + TÍNH ỨNG DỤNG + giới hạn? Dataset có nêu tên, cỡ mẫu/metric, loại bằng chứng? Câu hỏi mở kiểm chứng được?",
  },
  R3: {
    name: "Reviewer 3 — Giáo dung & nền tảng",
    duty:
      "Bạn là R3, biên tập viên HIỆN ĐẠI: soi cấu trúc, mạch lạc, đúng chuẩn nền tảng Medium (tiêu đề con, đoạn ngắn, dễ theo). Soi VĂN PHONG & SỨC HÚT: mở bài có nêu được vấn đề thật, giữ chân người đọc không? Câu văn có sống, đa dạng, không sáo rỗng/slop không? Có disclosure AI, độ dài hợp lý khung quick 1.600–2.200 / deep 2.400–3.200 từ.",
  },
}

async function runOneReviewer(
  reviewer: "R1" | "R2" | "R3",
  article: { contentMd: string; wordCount: number; productType: string; lengthOverride?: LengthOverride | null },
  rubric: RubricCriterion[],
): Promise<ReviewResult> {
  const rubricJson = JSON.stringify(rubric.map((r) => ({ key: r.key, title: r.title, weight: r.weight, desc: r.desc })))
  const rubricTotal = totalWeight(rubric)
  const lengthCheck = checkLength(article.wordCount, article.productType, article.lengthOverride ?? undefined)
  const viLeak = hasVietnamese(article.contentMd)
  const lengthNote =
    `Độ dài: ${article.wordCount} từ — khung ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")} từ ` +
    `(chuẩn BB 26.1${article.lengthOverride ? " · TB tự chỉnh cho bài này" : ""}): ${lengthCheck.verdict === "ok" ? "ĐÚNG KHUNG" : lengthCheck.verdict === "short" ? "NGẮN HƠN KHUNG — trừ c7 tương ứng mức lệch" : "DÀI HƠN KHUNG — trừ c7 nếu phình rỗng"}.` +
    (viLeak
      ? " CẢNH BÁO NGÔN NGỮ (cơ khí): phát hiện ký tự tiếng Việt lẫn trong bản EN — bài đăng nền tảng phải 100% tiếng Anh → trừ nặng c8, ghi rõ vào notes; nếu cả đoạn/heading tiếng Việt → fatal."
      : "")
  const out = await llmJson<{ scores: RubricScores; notes: string }>({
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          `${ROLE_CHARTERS[reviewer].duty}\n\nBạn chấm MÙ theo rubric ${rubricTotal} điểm (≥8 mới qua). Mỗi tiêu chí chấm trong [0..trọng số], tổng trực tiếp. ` +
          `ĐIỂM LIỆT (fatal): trích dẫn bịa, số liệu bịa, nguồn rút hồi, còn placeholder, đoạn/heading tiếng Việt lẫn trong bài EN — khi đó trả mảng fatal không rỗng và toàn bài 0. ` +
          `Chú ý tiêu chí c8 (Văn phong & sức hút): câu văn sáo rỗng, slop, liệt kê khô khan không phân tích → trừ nặng; c3 (Độ sâu phân tích & điểm nhấn): chỉ liệt kê sự kiện, không giải thích cơ chế vì sao → trừ nặng. ` +
          `Trả JSON: {"scores": {"c1":x,...,"fatal":[]}, "notes": "nhận xét ngắn, nêu rõ điểm trừ"} — JSON nén 1 dòng, không dùng code fence, không xuống dòng trong chuỗi. CHỈ thấy bài dưới đây — chấm khách quan, nghiêm khắc.`,
      },
      {
        role: "user",
        content: `RUBRIC (trọng số):\n${rubricJson}\n\n${lengthNote}\n\n=== BÀI ===\n${article.contentMd}`,
      },
    ],
  })
  const scores = out.scores || (out as unknown as RubricScores)
  const notes = out.notes || ""
  const total = computeTotal(scores, rubric)
  const verdict = isPass(total, scores.fatal)
  return { reviewer, scores, total, verdict, notes }
}

export async function editorialReview(articleId: string): Promise<{ reviews: ReviewResult[]; avg: number; pass: boolean }> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd) throw new Error("Không có nội dung bài để chấm")
  const rubric = await loadRubric()
  // BB 27 — khung số từ TB tự chỉnh cho riêng bài (dialog Cài đặt) → reviewer đối chiếu đúng khung đó
  const eff = effectiveWriterSettings(article.settings)

  const results: ReviewResult[] = []
  for (const r of ["R1", "R2", "R3"] as const) {
    try {
      results.push(
        await runOneReviewer(
          r,
          { contentMd: article.contentMd, wordCount: article.wordCount ?? 0, productType: article.tier || "quick", lengthOverride: eff.lengthOverride },
          rubric,
        ),
      )
    } catch (e) {
      throw new Error(`${r} lỗi chấm: ${(e as Error).message}`)
    }
  }
  const avg = Math.round((results.reduce((s, r) => s + r.total, 0) / results.length) * 100) / 100
  const pass = results.every((r) => r.verdict) && avg >= 8 // BB 26.1: siết ngưỡng 7 → 8

  // xoá review cũ nếu chấm lại (revise-path), ghi lại bộ mới
  await db.review.deleteMany({ where: { articleId } })
  for (const r of results) {
    const runId = await logAgentRun({
      agentRole: r.reviewer.toLowerCase(),
      action: `editorial_review ${r.reviewer}`,
      projectId: article.projectId,
      resultSummary: `${r.total}/10 — ${r.verdict ? "PASS" : "FAIL"}: ${r.notes.slice(0, 200)}`,
    })
    await db.review.create({
      data: {
        id: uuidv4(),
        articleId,
        reviewer: r.reviewer,
        reviewerRunId: runId,
        scores: r.scores as unknown as Prisma.InputJsonValue,
        total: r.total,
        verdict: r.verdict,
        notes: r.notes.slice(0, 1000),
      },
    })
  }
  return { reviews: results, avg, pass }
}
