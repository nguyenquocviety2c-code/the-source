// BAN BIÊN TẬP AI (BB 5.2) — 3 reviewer ĐỘC LẬP, CHẤM MÙ
// "agent chấm ≠ agent viết" bảo đảm bằng CONTEXT CÁCH LY (BB 3.13):
// mỗi reviewer chạy context riêng, chỉ thấy bài + rubric — không thấy Writer, không thấy nhau.
import { db } from "../db"
import { Prisma } from "@prisma/client"
import { loadRubric, computeTotal, isPass, type RubricScores } from "../rubric"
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
    duty: "Bạn là R1, biên tập viên kiểm tra SỰ THỰC & TRÍCH DẪN: mọi claim có trích dẫn thật, đối chiếu được, DOI hợp lệ, không rút hồi. Bạn soi từng câu tuyên bố, không tha thứ trích dẫn bịa.",
  },
  R2: {
    name: "Reviewer 2 — Chuyên gia khối",
    duty: "Bạn là R2, chuyên gia domain ML × Xã hội: soi ĐỘ SÂU, tính cập nhật, cân bằng lập luận (không one-sided), giá trị thực nghiệm: dataset có nêu tên? cỡ mẫu/metric? loại bằng chứng? câu hỏi mở kiểm chứng được?",
  },
  R3: {
    name: "Reviewer 3 — Giáo dung & nền tảng",
    duty: "Bạn là R3, biên tập viên HIỆNH ĐẠI: soi cấu trúc, mạch lạc, đúng chuẩn nền tảng Medium (tiêu đề con, đoạn ngắn, dễ theo), có disclosure AI, độ dài hợp lý khung quick 800–1200 từ.",
  },
}

async function runOneReviewer(
  reviewer: "R1" | "R2" | "R3",
  article: { contentMd: string; wordCount: number },
  rubricJson: string,
): Promise<ReviewResult> {
  const out = await llmJson<{ scores: RubricScores; notes: string }>({
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          `${ROLE_CHARTERS[reviewer].duty}\n\nBạn chấm MÙ theo rubric 10 điểm (≥7 mới qua). Mỗi tiêu chí chấm trong [0..trọng số], tổng trực tiếp. ` +
          `ĐIỂM LIỆT (fatal): trích dẫn bịa, số liệu bịa, nguồn rút hồi, còn placeholder — khi đó trả mảng fatal không rỗng và toàn bài 0. ` +
          `Trả JSON: {"scores": {"c1":x,...,"fatal":[]}, "notes": "nhận xét ngắn, nêu rõ điểm trừ"}. CHỈ thấy bài dưới đây — chấm khách quan, nghiêm khắc.`,
      },
      {
        role: "user",
        content: `RUBRIC (trọng số):\n${rubricJson}\n\nĐộ dài: ${article.wordCount} từ\n\n=== BÀI ===\n${article.contentMd}`,
      },
    ],
  })
  const scores = out.scores || (out as unknown as RubricScores)
  const notes = out.notes || ""
  const total = computeTotal(scores, await loadRubric())
  const verdict = isPass(total, scores.fatal)
  return { reviewer, scores, total, verdict, notes }
}

export async function editorialReview(articleId: string): Promise<{ reviews: ReviewResult[]; avg: number; pass: boolean }> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd) throw new Error("Không có nội dung bài để chấm")
  const rubric = await loadRubric()
  const rubricJson = JSON.stringify(rubric.map((r) => ({ key: r.key, title: r.title, weight: r.weight, desc: r.desc })))

  const results: ReviewResult[] = []
  for (const r of ["R1", "R2", "R3"] as const) {
    try {
      results.push(await runOneReviewer(r, { contentMd: article.contentMd, wordCount: article.wordCount ?? 0 }, rubricJson))
    } catch (e) {
      throw new Error(`${r} lỗi chấm: ${(e as Error).message}`)
    }
  }
  const avg = Math.round((results.reduce((s, r) => s + r.total, 0) / results.length) * 100) / 100
  const pass = results.every((r) => r.verdict) && avg >= 7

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
