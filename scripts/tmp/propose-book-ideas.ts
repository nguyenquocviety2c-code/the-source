// ĐỀ XUẤT BỔ SUNG KHÍA CẠNH CÒN TRỐNG — sách "Bản đồ các hệ thống RAG hiện đại"
// (TB yêu cầu 06/12/2026: "tiến hành đề xuất bổ sung thêm từ cổng 1 hoặc module
// Ý tưởng — nếu cổng 1 đã đủ thì không cần đề xuất thêm từ ý tưởng")
//
// Kết quả điều tra: Cổng 1 đã ĐỦ cho ch1 (24 chờ), ch2 (65), ch3 (6), ch4 (29),
// ch5-hallucination (1), ch6 (11+multi-hop 4+depth 4), ch8-eval framework (19).
// Còn 8 khía cạnh KHÔNG có gì chờ ở Cổng 1 (module Ý tưởng cũng không có gì
// khớp — đã quét 303 ý tưởng đang mở) → tạo ý tưởng TB mới nhắm đúng 8 chỗ trống.
// Qua POST /api/ideas (đúng luồng gốc) — origin=tb, status=new.
const IDEAS: {
  question: string
  context: string
  field: string
  tags: string[]
}[] = [
  // ── Chương 0 · Bản đồ tiến hoá RAG — 0 đề tài chờ ở Cổng 1, mục "đón thêm: tổng quan, phân loại"
  {
    question:
      "Các hệ thống RAG hiện đại 2023–2026 nên được phân loại theo trục nào để bản đồ kiến trúc phản ánh đúng sự đánh đổi chi phí–chất lượng–độ trễ: theo cấu trúc tri thức (flat, hierarchical, graph), theo cơ chế kiểm soát (reflective, corrective, adaptive), hay theo điểm can thiệp trong pipeline?",
    context:
      "Chương 0 'Bản đồ tiến hoá RAG' đã có 3 bài đăng nhưng không có đề tài nào chờ duyệt Cổng 1 — chương tuyên bố 'đón thêm bài tổng quan, phân loại, khảo sát tiến hoá kiến trúc RAG' mà nguồn cung đang trống hoàn toàn. Bài phân loại là mảnh khung sườn để 7 chương sau treo vào.",
    field: "retrieval_rag",
    tags: ["taxonomy", "survey", "architecture"],
  },
  {
    question:
      "Tổ hợp tín hiệu nào (độ phức tạp câu hỏi, chi phí token, độ tươi tri thức, yêu cầu truy vết nguồn) quyết định khi nào một hệ thống nên dùng RAG thay vì fine-tune miền, dùng long-context thay vì retrieval, hay nâng lên agentic retrieval — và ngưỡng chuyển tiếp giữa các mức nằm ở đâu?",
    context:
      "Chương 0 còn thiếu bài 'bản đồ quyết định khi nào chọn hệ nào' — các bài đăng hiện tại mô tả từng hệ rời rạc. Cổng 1 không có đề tài nào phủ khía cạnh này; phép so sánh RAG vs fine-tuning (hướng RAFT) cũng chưa xuất hiện ở bất kỳ chương nào của sách.",
    field: "retrieval_rag",
    tags: ["decision map", "rag vs fine-tuning", "long-context"],
  },
  // ── Chương 1 · Biến đổi truy vấn — query decomposition: 0 ở cả Cổng 1 lẫn Ý tưởng
  {
    question:
      "Khi nào phân rã câu hỏi phức tạp thành chuỗi câu hỏi con (query decomposition) cho kết quả retrieval tốt hơn so với truy vấn nguyên vẹn hay biến đổi truy vấn đơn (rewrite, HyDE), và chi phí multi-query nào đáng trả ở kho nguồn lớn?",
    context:
      "Chương 1 'Biến đổi truy vấn' đã đăng HyDE, rewriting, step-back nhưng chưa có bài về query decomposition/multi-query — mục 'đón thêm' của chương chưa được phủ và cả Cổng 1 lẫn module Ý tưởng đều không có đề tài khớp.",
    field: "retrieval_rag",
    tags: ["query decomposition", "multi-query", "retrieval"],
  },
  // ── Chương 3 · Đơn vị retrieval — so sánh chiến lược chunking: 0 ở cả hai
  {
    question:
      "Chiến lược phân đoạn nào (fixed-window, semantic, recursive, late chunking, contextual retrieval) tối ưu cho loại tài liệu nào, và tại sao sai số biên giới phân đoạn lại tấn công khác nhau theo từng chiến lược ở các loại truy vấn khác nhau?",
    context:
      "Chương 3 có bài về late chunking và contextual retrieval riêng lẻ nhưng chưa có bài đối chiếu tổng thể các chiến lược chunking — mục 'đón thêm' còn trống ở cả Cổng 1 lẫn module Ý tưởng.",
    field: "retrieval_rag",
    tags: ["chunking", "retrieval units", "boundary"],
  },
  // ── Chương 5 · Tự phản tư — confidence calibration: 0 ở Cổng 1 (15 ý tưởng hiện có đều gắn FLARE/DRAGIN/CRAG = chương 6)
  {
    question:
      "Cơ chế nào hiệu chuẩn độ tin cậy của retrieval và sinh văn bản trong RAG (verbalized confidence, entropy token, quy về thang điểm chuẩn hoá) để hệ thống biết khi nào nên truy xuất lại hay từ chối trả lời (abstention), và hiệu chuẩn đó tái phân bố lỗi thế nào giữa ảo giác và bỏ sót?",
    context:
      "Chương 5 tuyên bố 'đón thêm bài về confidence calibration và hallucination detection' — Cổng 1 không có đề tài hiệu chuẩn nào; các ý tưởng đang mở đều gắn với FLARE/DRAGIN/CRAG riêng lẻ (thuộc chương 6) chứ chưa có bài hiệu chuẩn tổng quát cho chương 5.",
    field: "retrieval_rag",
    tags: ["calibration", "confidence", "abstention"],
  },
  // ── Chương 8 · Đo lường — regression testing + golden set: 0 ở cả hai
  {
    question:
      "Kiểm thử hồi quy cho pipeline retrieval nên chốt tập tín hiệu nào (drift phân phối truy vấn, điểm metric thành phần, embeddings của kho) để phát hiện suy giảm chất lượng âm thầm sau mỗi lần đổi chunking, reranker hay mô hình nhúng — trước khi người dùng phàn nàn?",
    context:
      "Chương 8 'Đo lường RAG' tuyên bố 'đón thêm regression testing cho retrieval' — không có đề tài nào chờ ở Cổng 1 và cũng không có ý tưởng nào khớp. Đề tài nhắm khung production vì cuốn sách đối chiếu hệ thống thật ở mọi chương.",
    field: "evaluation",
    tags: ["regression testing", "evaluation", "production"],
  },
  {
    question:
      "Quy trình tự dựng golden set cho RAG nên đánh đổi thế nào giữa độ phủ đề tài, tính đại diện phân phối truy vấn thật và chi phí chú thích người — và cỡ mẫu nhỏ nhất để metric trên golden set đủ nhạy phát hiện khác biệt kiến trúc (ví dụ đổi reranker) là bao nhiêu?",
    context:
      "Chương 8 có bài về thiên lệch LLM-as-judge nhưng chưa có bài thực hành tự dựng golden set — mục 'đón thêm' còn trống ở cả Cổng 1 lẫn module Ý tưởng.",
    field: "evaluation",
    tags: ["golden set", "evaluation", "annotation"],
  },
  // ── SÁCH-LEVEL · Bảo mật RAG — lỗ hổng duy nhất ở tầm cả cuốn sách
  {
    question:
      "Cơ chế nào phát hiện và cô lập nhiễm độc kho tri thức (corpus poisoning) cùng lệnh chèn qua tài liệu (prompt injection) trong RAG trước khi lây vào phần trả lời, và lớp phòng thủ nào (lọc nguồn, phân tách ngữ cảnh, kiểm tra bất biến) đáng chi phí ở hệ thống xuất bản thật?",
    context:
      "Khía cạnh bảo mật RAG chưa được chương nào của sách khai thác và không có đề tài chờ Cổng 1 hay ý tưởng đang mở nào khớp — lỗ hổng duy nhất ở tầm cả cuốn sách. Phù hợp nhất chương 5 (sửa lỗi retrieval) hoặc tách chương mới nếu TB thấy đáng nâng cấp cấu trúc sách.",
    field: "retrieval_rag",
    tags: ["security", "corpus poisoning", "prompt injection"],
  },
]

async function main() {
  console.log(`Tạo ${IDEAS.length} ý tưởng đề xuất qua POST /api/ideas…\n`)
  const created: string[] = []
  for (const i of IDEAS) {
    const res = await fetch("http://localhost:3000/api/ideas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: i.question, context: i.context, domain: "formal", field: i.field, tags: i.tags }),
    })
    const body = (await res.json().catch(() => null)) as { id?: string; field?: string; error?: string } | null
    console.log(`  ${res.status} → field=${body?.field ?? "?"} ${body?.error ?? ""} ${body?.id ?? ""}`)
    if (res.ok && body?.id) created.push(`${i.tags.join("/")}: ${i.question.slice(0, 80)}`)
  }
  console.log(`\nĐã tạo: ${created.length}/${IDEAS.length}`)
  for (const c of created) console.log(`  · ${c}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
