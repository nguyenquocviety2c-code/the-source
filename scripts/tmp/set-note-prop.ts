// GHI CHỈ ĐỊNH SỬA VÀO settings.notes CỦA BÀI PROPOSITION-LEVEL (đòn bẩy TB thiết kế sẵn,
// ưu tiên cao nhất trong prompt rewrite) — dẫn nguyên quy tắc NGUỒN GỐC SỐ LIỆU của TB 03/12
// + danh sách số liệu bịa để lượt enrich kế tiếp loại bỏ. Giữ nguyên key khác trong settings.
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const AID = "2c7dbc00-7b7a-4170-83bc-548b40e2858a"

const NOTE =
  "SỬA BẮT BUỘC LƯỢT NÀY (theo quy tắc NGUỒN GỐC SỐ LIỆU của TB 03/12 — nêu số liệu phải kèm tên nghiên cứu + cách triển khai khi nguồn có đủ; nguồn không có thì LƯỢC BỎ, tuyệt đối không bịa): " +
  "lượt viết lại trước đã BỊA các số liệu không có trong nguồn — XOÁ SẠCH các câu chứa: '62% precision / 87% precision trên MedQA 10,000 câu hỏi', 'PROPS đạt 82% precision', '82% Precision@5 vs 68% vs 52% trên HotpotQA/FEVER/MedQA', 'Context Dilution Index 1:3 vs 1:8 vs 1:15', '4.2 giây/tài liệu vs 0.8 vs 0.1', 'domain-specific hơn 18-22%', '50 nhà nghiên cứu pháp lý + 42%', 'y tế sinh học + 24%', 'viễn thông + 18%' — đây là phát minh của lượt viết trước, hội đồng đã phát hiện và FAIL bài. " +
  "Chỉ giữ số liệu THẬT có trong paper nguồn (đọc kỹ abstract/danh mục nguồn); paper Dense X Retrieval (arXiv 2312.06648) là nguồn gốc về proposition-level retrieval — các claim về cơ chế extraction/đặc tính proposition PHẢI trích paper này. " +
  "Thu gọn về khung 1.800–2.200 từ: bỏ đoạn liệt kê kết quả, giữ phân tích cơ chế."

async function main() {
  const a = await db.article.findUnique({ where: { id: AID }, select: { settings: true } })
  const prev = (a?.settings as Record<string, unknown> | null) ?? {}
  await db.article.update({
    where: { id: AID },
    data: { settings: { ...prev, notes: NOTE } },
  })
  console.log("✓ ghi chú TB đã lưu vào settings.notes (giữ keys:", Object.keys({ ...prev, notes: "" }).join(", "), ")")
  await db.$disconnect()
}
main()
