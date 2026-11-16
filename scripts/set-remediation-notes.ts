// GHI CHÚ KHẮC PHỤC CỦA TỔNG BIÊN TẬP vào cài đặt 4 bài chưa đạt Cổng 2 (BB 33).
// effectiveWriterSettings() đưa notes vào prompt REWRITE với mức ưu tiên CAO NHẤT
// ("CHỈ ĐỊNH CỦA TỔNG BIÊN TẬP — bắt buộc tuân theo") → lượt "Nghiên cứu bổ sung"
// kế tiếp sẽ khắc phục đúng căn nguyên từng bài. Giữ nguyên lengthOverride/questions/angles.
// Chạy: (unset DATABASE_URL; bun scripts/set-remediation-notes.ts)
import { db } from "../src/lib/db"

type Note = { id: string; label: string; notes: string }

const NOTES: Note[] = [
  {
    id: "e4b1d022-df02-4e08-94c6-3626e42bb35e",
    label: "AI & Banking Labor Markets",
    notes:
      "Căn nguyên: bài MẤT ánh xạ trích dẫn (lượt enrich cũ dở dang xoá mapping không ghi lại) + ngắn 435 từ so khung. " +
      "Ưu tiên: (1) đánh số lại TOÀN BỘ trích dẫn từ nguồn kho — mọi số liệu phải khớp nguồn thật; " +
      "(2) mở rộng phân tích cơ chế AI tái cấu trúc lao động ngân hàng: việc nào mất, việc nào mới, kỹ năng nào lên giá — kèm số liệu trích dẫn được; " +
      "(3) thêm đoạn đối chiếu góc nhìn trái chiều (nghiên cứu thấy ảnh hưởng nhỏ hơn dự báo). " +
      "Cấm cụm sáo rỗng 'profound restructuring', 'unprecedented opportunities'.",
  },
  {
    id: "d964fdfc-4c31-4c0e-a740-c6a599dc35bd",
    label: "Algorithmic Hiring Systems",
    notes:
      "Căn nguyên: 5 trích dẫn GÁN NHẦM NGUỒN — kiểm cơ khí cosine 0.10–0.14: bài tuyển dụng lại trích nghiên cứu radiology (Data Scaling Laws) và giáo dục (CobbleAI). " +
      "Ưu tiên: (1) gán lại MỌI claim cho nguồn thật sự về tuyển dụng/thuật toán nhân sự; claim không có nguồn tương đồng thì BỎ, không giữ số liệu mồ côi; " +
      "(2) không dồn quá 5 claim vào một nguồn duy nhất; " +
      "(3) đào sâu cơ chế: audit intervention thay đổi kết quả tuyển dụng BẰNG CÁCH NÀO (đo ở khâu nào, tác động bao nhiêu, vì sao).",
  },
  {
    id: "1d8f8a48-102b-46a4-80f8-8c18b104c5dc",
    label: "The Creative Paradox",
    notes:
      "Căn nguyên: dài 294 từ VƯỢT khung 2.400–3.200 + trích dẫn [2] đối chiếu yếu (cosine 0.14) + nhiều đoạn liệt kê không phân tích cơ chế. " +
      "Ưu tiên: (1) siết về đúng khung — cắt phần liệt kê trùng lặp, giữ các phân tích cơ chế sâu nhất; " +
      "(2) siết claim [2] cho khớp đúng nội dung nguồn hoặc đổi nguồn phù hợp hơn; " +
      "(3) thay cụm sáo rỗng 'fundamentally transform', 'profound implications' bằng số liệu/cơ chế cụ thể trích dẫn được.",
  },
  {
    id: "3d047a2e-dc73-4804-9080-718381901d24",
    label: "DML & Sensitivity Analysis",
    notes:
      "Căn nguyên: claim định lượng trút chung chung vào [1] (cosine 0.13 — nguồn chính không chứa các con số như 'reduce bias by up to 40%'), thiếu cơ chế. " +
      "Ưu tiên: (1) MỌI số liệu phải khớp đúng nguồn trích — không có nguồn nói con số đó thì bỏ con số; " +
      "(2) bổ sung phân tích cơ chế vì sao DML giảm thiên lệch (Neyman-orthogonal score, cross-fitting, Frisch-Waugh-Lovell) thay vì liệt kê ứng dụng; " +
      "(3) đối chiếu giới hạn của DML và khi nào sensitivity analysis bắt buộc.",
  },
]

for (const n of NOTES) {
  const art = await db.article.findUnique({ where: { id: n.id }, select: { settings: true, title: true } })
  if (!art) {
    console.log(`✗ ${n.label}: KHÔNG TÌM THẤY bài`)
    continue
  }
  const cur = (art.settings ?? {}) as Record<string, unknown>
  const next = {
    savedAt: new Date().toISOString(),
    lengthMin: typeof cur.lengthMin === "number" ? cur.lengthMin : null,
    lengthMax: typeof cur.lengthMax === "number" ? cur.lengthMax : null,
    questions: Array.isArray(cur.questions) ? cur.questions : [],
    angles: Array.isArray(cur.angles) ? cur.angles : [],
    notes: n.notes,
  }
  await db.article.update({ where: { id: n.id }, data: { settings: next } })
  console.log(`✓ ${n.label} — đã ghi ghi chú khắc phục (${n.notes.length} ký tự)`)
}
process.exit(0)
