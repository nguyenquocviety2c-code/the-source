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
import { factCheckArticle, type FactCheckResult } from "./factcheck"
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
      "Bạn là R1, biên tập viên kiểm tra SỰ THỰC & TRÍCH DẪN: mọi claim có trích dẫn thật, đối chiếu được, DOI hợp lệ, không rút hồi. Bạn soi từng câu tuyên bố, không tha thứ trích dẫn bịa. DOI arXiv (10.48550/…) là DOI hợp lệ đã đăng ký chính thức; preprint arXiv/Hugging Face là văn liệu chính thống của lĩnh vực AI (nhiều hệ RAG mới chỉ tồn tại dạng preprint) — KHÔNG gạt nguồn chỉ vì “không phải tạp chí” khi phần kiểm chứng cơ khí đã xác nhận DOI sống và claims khớp.",
  },
  R2: {
    name: "Reviewer 2 — Chuyên gia khối",
    duty:
      "Bạn là R2, chuyên gia domain ML × Xã hội. Soi ĐỘ SÂU PHÂN TÍCH theo khung: bài có nêu rõ VẤN ĐỀ được giải quyết là gì không? Có ĐIỂM NHẤN (key findings) được phân tích cơ chế vì sao, chứ không chỉ liệt kê? Có đối chiếu nhiều góc nhìn, nêu điểm bất đồng? Có nêu TRIỂN VỌNG mở ra + TÍNH ỨNG DỤNG + giới hạn? Dataset có nêu tên, cỡ mẫu/metric, loại bằng chứng? Số liệu trích từ một nghiên cứu, thử nghiệm hay thí nghiệm có nêu kèm TÊN nghiên cứu đó, CÁCH TRIỂN KHAI và NGƯỜI/TỔ CHỨC thực hiện khi nguồn cung cấp các thông tin này không (chỉ thị TB 03/12 — số liệu mà nguồn có rõ nguồn gốc nhưng bài không nêu thì ghi vào notes)? Câu hỏi mở kiểm chứng được?",
  },
  R3: {
    name: "Reviewer 3 — Giáo dung & nền tảng",
    duty:
      "Bạn là R3, biên tập viên HIỆN ĐẠI: soi cấu trúc, mạch lạc, đúng chuẩn nền tảng Medium (tiêu đề con, đoạn ngắn, dễ theo). Soi VĂN PHONG & SỨC HÚT: mở bài có nêu được vấn đề thật, giữ chân người đọc không? Câu văn có sống, đa dạng, không sáo rỗng/slop không? Độ dài theo chính sách TB 25/11: KHÔNG chấp nhận ngắn hơn mức tối thiểu (quick 1.600 / deep 2.400 từ) — trừ c7 nặng; VƯỢT mức tối đa (2.200 / 3.200) KHÔNG trừ chỉ vì vượt — TB chấp nhận dài hơn để bài hoàn chỉnh, chỉ trừ khi phình rỗng (đoạn đệm/lặp/liệt kê vô nghĩa); bài kết thúc phải trọn vẹn, không đứt giữa câu.",
  },
}

async function runOneReviewer(
  reviewer: "R1" | "R2" | "R3",
  article: { contentMd: string; wordCount: number; productType: string; lengthOverride?: LengthOverride | null },
  rubric: RubricCriterion[],
  mechNote: string,
): Promise<ReviewResult> {
  const rubricJson = JSON.stringify(rubric.map((r) => ({ key: r.key, title: r.title, weight: r.weight, desc: r.desc })))
  const rubricTotal = totalWeight(rubric)
  const lengthCheck = checkLength(article.wordCount, article.productType, article.lengthOverride ?? undefined)
  const viLeak = hasVietnamese(article.contentMd)
  const lengthNote =
    `Độ dài: ${article.wordCount} từ — khung ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")} từ ` +
    `(chuẩn BB 26.1${article.lengthOverride ? " · TB tự chỉnh cho bài này" : ""}): ` +
    (lengthCheck.verdict === "ok"
      ? "ĐÚNG KHUNG"
      : lengthCheck.verdict === "short"
        ? "NGẮN HƠN SÀN TỐI THIỂU — chính sách TB 02/12 KHÔNG chấp nhận thiếu dù 1 từ: trừ c7 nặng theo mức lệch, yêu cầu viết lại bổ sung"
        : "DÀI HƠN MỐC TỐI ĐA — chính sách TB 02/12: KHÔNG trừ c7 chỉ vì vượt max (TB chấp nhận dài hơn để bài hoàn chỉnh); CHỈ trừ c7 nếu phình rỗng (đoạn đệm, lặp, liệt kê vô nghĩa)") + `. Bài phải kết thúc trọn vẹn (đủ phần kết + References + Research Appendix, không đứt giữa câu) — kết cụt là khuyết tật nghiêm trọng, trừ nặng cả c7 và nêu rõ vào notes.` +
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
          `QUAN TRỌNG VỀ DOI: phần "KIỂM CHỨNG CƠ KHÍ" (doi.org + Crossref, chạy trực tiếp) là CHUẨN TUYỆT ĐỐI về trạng thái sống/chết của DOI — KHÔNG tự đoán "DOI không tồn tại" từ trí nhớ (model không thể biết nguồn mới công bố). Chỉ trừ c1 vì DOI khi cơ khí báo chết/rút hồi, hoặc khi nguồn CÕN SỐNG nhưng nội dung không liên quan/claims vượt quá bằng chứng nguồn. DOI arXiv (10.48550/…) là DOI hợp lệ — KHÔNG trừ c1/c2 chỉ vì nguồn là preprint arXiv/HF khi cơ khí đã xác nhận sống. ` +
          `TIÊU CHÍ C7 — CHÍNH SÁCH TB 02/12 (bắt buộc tuân thủ, KHÔNG suy diễn ngược): bài NGẮN hơn sàn tối thiểu → trừ nặng; bài VƯỢT max → KHÔNG trừ chỉ vì vượt (max chỉ là mốc mềm, TB chấp nhận bài dài hơn để hoàn chỉnh) — chỉ trừ c7 khi bài phình rỗng (đoạn đệm, lặp, liệt kê vô nghĩa). ` +
          `Trả JSON: {"scores": {"c1":x,...,"fatal":[]}, "notes": "nhận xét ngắn, nêu rõ điểm trừ"} — JSON nén 1 dòng, không dùng code fence, không xuống dòng trong chuỗi. CHỈ thấy bài dưới đây — chấm khách quan, nghiêm khắc.`,
      },
      {
        role: "user",
        content: `RUBRIC (trọng số):\n${rubricJson}\n\n${lengthNote}\n\n${mechNote}\n\n=== BÀI ===\n${article.contentMd}`,
      },
    ],
  })
  const scores = out.scores || (out as unknown as RubricScores)
  const notes = out.notes || ""
  const total = computeTotal(scores, rubric)
  const verdict = isPass(total, scores.fatal)
  return { reviewer, scores, total, verdict, notes }
}

// BB 33 — ghi chú CƠ KHÍ về trích dẫn (doi.org/Crossref + cosine claim↔nguồn) đưa
// vào prompt MỌI reviewer: đúng chuẩn "máy đo dữ kiện, người đo nội dung" — reviewer
// hết cảnh gán "DOI không tồn tại" cho nguồn 2025–2026 ngoài knowledge cutoff.
function buildMechanicalNote(fc: FactCheckResult | null): string {
  if (!fc || fc.checks.length === 0) return "KIỂM CHỨNG CƠ KHÍ: (không có dữ liệu)"
  const dead = fc.checks.filter((c) => c.status === "fail")
  const weak = fc.checks.filter((c) => c.status === "warn")
  const alive = fc.checks.filter((c) => c.status === "pass")
  const parts = [
    `KIỂM CHỨNG CƠ KHÍ (${fc.checks.length} trích dẫn — doi.org/Crossref kiểm trực tiếp, CHUẨN TUYỆT ĐỐI):`,
    `- ${alive.length} trích dẫn SỐNG & khớp nguồn — KHÔNG được coi là bịa/không tồn tại dù bạn chưa từng thấy nguồn (có thể mới công bố).`,
  ]
  if (dead.length > 0) {
    parts.push(
      `- ${dead.length} trích dẫn LỖI THẬT (điểm liệt): ${dead
        .map((c) => `[${c.citationNo}] ${c.note ?? "DOI chết/rút hồi"}`)
        .join("; ")}`,
    )
  }
  if (weak.length > 0) {
    parts.push(
      `- ${weak.length} trích dẫn CẢNH BÁO (cần soi nội dung): ${weak
        .map((c) => `[${c.citationNo}] ${c.note ?? "đối chiếu yếu"}`)
        .join("; ")}`,
    )
  }
  if (dead.length === 0 && weak.length === 0) {
    parts.push("- Không có lỗi cơ khí nào — mọi DOI sống, mọi claim khớp nguồn về mặt đối chiếu.")
  }
  return parts.join("\n")
}

export async function editorialReview(
  articleId: string,
  /** kết quả factcheck cơ khí sẵn có (tránh chạy lại); thiếu → tự chạy lấy (BB 33) */
  precomputed?: FactCheckResult,
): Promise<{ reviews: ReviewResult[]; avg: number; pass: boolean }> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd) throw new Error("Không có nội dung bài để chấm")
  const rubric = await loadRubric()
  // BB 27 — khung số từ TB tự chỉnh cho riêng bài (dialog Cài đặt) → reviewer đối chiếu đúng khung đó
  const eff = effectiveWriterSettings(article.settings)

  // BB 33 — cơ khí đo DOI/cosine 1 LẦN, chia cho cả 3 reviewer (chống đoán mò)
  let fc: FactCheckResult | null = precomputed ?? null
  if (!fc) {
    try {
      fc = await factCheckArticle(articleId)
    } catch {
      fc = null // lỗi mạng — reviewer chấm không có ghi chú cơ khí (như cũ)
    }
  }
  const mechNote = buildMechanicalNote(fc)

  const results: ReviewResult[] = []
  for (const r of ["R1", "R2", "R3"] as const) {
    try {
      results.push(
        await runOneReviewer(
          r,
          { contentMd: article.contentMd, wordCount: article.wordCount ?? 0, productType: article.tier || "quick", lengthOverride: eff.lengthOverride },
          rubric,
          mechNote,
        ),
      )
    } catch (e) {
      throw new Error(`${r} lỗi chấm: ${(e as Error).message}`)
    }
  }
  const avg = Math.round((results.reduce((s, r) => s + r.total, 0) / results.length) * 100) / 100
  // TB 28/11/2026 — "bài hoàn thành điểm TRÊN 8 (>8) mới tự động triển khai bản VI;
  // điểm không trên 8 thì xác định thiếu sót + đánh giá lại": ngưỡng hội đồng siết
  // từ >=8 thành >8 nghiêm ngặt (điểm 8.0 tròn = KHÔNG đạt → status revision, vòng
  // viết lại nạp nhận xét trừ điểm của cả 3 reviewer rồi chấm lại).
  const pass = results.every((r) => r.verdict) && avg > 8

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
