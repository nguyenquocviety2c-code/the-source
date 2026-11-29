// THE SOURCE — sửa bản dịch VI bài "When Weighted RRF Outperforms..." (27/11)
// Nguồn: scripts/tmp/rrf-vi-backup.json (bản TB đã biên tập — user đã sửa tiêu đề).
// Chạy:  bun scripts/tmp/rrf-vi-fix.ts --dry   (chỉ báo cáo, không ghi gì)
//        bun scripts/tmp/rrf-vi-fix.ts         (in bản đã vá ra stdout — KHÔNG ghi DB)
// Lưu ý: script KHÔNG tự ghi DB — bản cuối được lưu qua API vi-edit của app
// (đúng semantics "TB biên tập bản VI" — giữ cờ viEditedByTb).
import fs from "fs"

type Fix = { find: string; replace: string; note: string }

// Mỗi `find` phải khớp ĐÚNG 1 lần trong bản gốc — sai thì dry-run báo lỗi.
export const FIXES: Fix[] = [
  // ── Chính tả / từ bị gãy ──
  { find: "Cách tiếp cán", replace: "Cách tiếp cận", note: "đánh máy thiếu dấu" },
  { find: "Sự tinh toán toán học của RRF nằm ở tính đơn giản của nó: rank_i = 1 / (k + rank_i), trong đó k là một hằng số thường nhỏ (thường là 60)", replace: "Vẻ thanh lịch toán học của RRF nằm ở sự đơn giản của nó: rank_i = 1 / (k + rank_i), trong đó k là một hằng số nhỏ (thường bằng 60)", note: "tinh→tính; EN là 'mathematical elegance', không phải 'calculation'" },
  { find: "như kiến thức đồ, RRF", replace: "như đồ thị tri thức, RRF", note: "từ gãy 'kiến thức đồ'" },
  { find: "kiến thức đồ có thể thể hiện các mối quan hệ", replace: "đồ thị tri thức có thể thể hiện các mối quan hệ", note: "từ gãy 'kiến thức đồ'" },
  { find: "điểm số mớiness rõ ràng để điều chỉnh thứ ưu tiên của nguồn", replace: "các điểm độ mới (recency) tường minh để điều chỉnh thứ tự ưu tiên của nguồn", note: "'mớiness' = dịch dở 'freshness'; thiếu 'tự' ở 'thứ tự ưu tiên'" },
  { find: "cách các lâm sàng sư tiếp cận", replace: "cách các chuyên gia lâm sàng tiếp cận", note: "từ gãy 'lâm sàng sư'" },

  // ── Thuật ngữ sai / lệch chuẩn nhà ──
  { find: "các hệ thống Truy xuất Gia tăng Tạo (Retrieval-Augmented Generation - RAG)", replace: "các hệ thống RAG (Retrieval-Augmented Generation)", note: "chuẩn nhà: giữ nguyên viết tắt RAG, không bẻ 'Truy xuất Gia tăng Tạo'" },
  { find: "Phương pháp Rank Fusion Tương hỗ Tiêu chuẩn (Standard Reciprocal Rank Fusion - RRF)", replace: "Phương pháp Tổng hợp Hạng Tương hỗ Tiêu chuẩn (Standard Reciprocal Rank Fusion - RRF)", note: "đồng bộ thuật ngữ với bài RRF cơ bản ('Tổng hợp Hạng Tương hỗ')" },
  { find: "Phân tích Chế độ Thất bại và Tác động", replace: "Phân tích Chế độ Hỏng hóc và Tác động", note: "'failure mode' = 'chế độ hỏng hóc' (đồng bộ phần phụ lục)" },
  { find: "các kiến thức đồ thị lâm sàng (clinical knowledge graphs) vượt trội", replace: "đồ thị tri thức lâm sàng (clinical knowledge graphs) vượt trội", note: "trật tự từ 'kiến thức đồ thị' → 'đồ thị tri thức'" },
  { find: "việc truy xuất dựa trên kiến thức đồ thị đạt độ chính xác", replace: "việc truy xuất dựa trên đồ thị tri thức đạt độ chính xác", note: "đồng bộ thuật ngữ 'đồ thị tri thức'" },
  { find: "kiến thức đồ thị lâm sàng thường cung cấp", replace: "đồ thị tri thức lâm sàng thường cung cấp", note: "đồng bộ thuật ngữ 'đồ thị tri thức'" },
  { find: "Những ưu điểm cấu trúc của kiến thức đồ thị trở nên", replace: "Những ưu điểm cấu trúc của đồ thị tri thức trở nên", note: "đồng bộ thuật ngữ (lỗi sót 'kiến thức đồ thị')" },
  { find: "ưu tiên kiến thức lâm sàng từ các đồ thị kiến thức hơn các tài liệu tổng quát", replace: "ưu tiên đồ thị tri thức lâm sàng hơn các tài liệu tổng quát", note: "EN là 'prioritizing clinical knowledge graphs' — không phải 'knowledge from graphs'" },
  { find: "Các đồ thị kiến thức đóng một vai trò", replace: "Các đồ thị tri thức đóng một vai trò", note: "đồng bộ thuật ngữ" },
  { find: "Sự tích hợp đồ thị kiến thức với RAG", replace: "Sự tích hợp đồ thị tri thức với RAG", note: "đồng bộ thuật ngữ" },
  { find: "đồ thị kiến thức không chỉ đóng vai trò", replace: "đồ thị tri thức không chỉ đóng vai trò", note: "đồng bộ thuật ngữ" },
  { find: "một lớp siêu giúp xác định", replace: "một lớp trung gian (meta-layer) giúp xác định", note: "'lớp siêu' đọc gãy — EN 'meta-layer'" },
  { find: "yêu cầu kiến thức sự thật, suy luận", replace: "yêu cầu tri thức thực tế, suy luận", note: "EN 'factual knowledge' = 'tri thức thực tế'" },
  { find: "các chuẩn đoán chuyên biệt như mmRAG", replace: "các bộ chuẩn (benchmark) chuyên biệt như mmRAG", note: "'chuẩn đoán' = chẩn đoán y khoa; EN là 'benchmark'" },
  { find: "Việc phát triển các chuẩn mực chuyên biệt như mmRAG là một bước tiến quan trọng trong hướng này, nhưng cần thêm công việc để tạo ra các quy trình đánh giá toàn diện, đánh giá các khía cạnh khác nhau của việc truy xuất có trọng lượng", replace: "Việc phát triển các bộ chuẩn (benchmark) chuyên biệt như mmRAG là một bước tiến quan trọng theo hướng này, nhưng vẫn cần thêm nỗ lực để xây dựng các quy trình đánh giá toàn diện, đánh giá các khía cạnh khác nhau của việc truy xuất có trọng số", note: "'chuẩn mực'→'bộ chuẩn'; 'trọng lượng'→'trọng số'; 'thêm công việc' dịch word-by-word" },
  { find: "các hệ thống được đánh trọng lượng và động có thể mang lại", replace: "các hệ thống có trọng số và động có thể mang lại", note: "'đánh trọng lượng' là dịch sai 'weighted'" },
  { find: "Các hàm ý đạo đức của các hệ thống truy xuất có trọng lượng", replace: "Các hàm ý đạo đức của các hệ thống truy xuất có trọng số", note: "'trọng lượng' → 'trọng số'" },
  { find: "việc đánh trọng số nguồn trong các hệ thống RAG", replace: "việc gán trọng số nguồn trong các hệ thống RAG", note: "'đánh trọng số' → 'gán trọng số' (EN 'source weighting')" },
  { find: "các hệ thống đánh trọng số tự cải tiến", replace: "các hệ thống gán trọng số tự cải tiến", note: "'đánh trọng số' → 'gán trọng số'" },
  { find: "cải thiện các chiến lược đánh trọng số theo thời gian", replace: "cải thiện các chiến lược gán trọng số theo thời gian", note: "'đánh trọng số' → 'gán trọng số'" },
  { find: "một hệ thống CBNB (câu hỏi - đáp án bệnh nhân) thực hiện đồ thị tri thức có trọng số với mô hình ngôn ngữ lớn (LLM), cho thấy đồ thị tri thức lâm sàng vượt trội hơn các nguồn văn bản tổng quát đối với các truy vấn liên quan đến triệu chứng về độ chính xác lên đến 34%", replace: "một hệ thống hỏi–đáp cho bệnh nhân (patient QA) kết hợp đồ thị tri thức có trọng số với mô hình ngôn ngữ lớn (LLM), cho thấy đồ thị tri thức lâm sàng vượt trội hơn các nguồn văn bản tổng quát tới 34% về độ chính xác với các truy vấn liên quan đến triệu chứng", note: "'CBNB' là từ bịa; sắp lại cụm '34% accuracy' cho đúng nghĩa EN" },
  { find: "Tập dữ liệu CBNB y tế", replace: "Tập dữ liệu hỏi–đáp y tế", note: "'CBNB' là từ bịa" },
  { find: "mmRAG giới thiệu một tiêu chuẩn mô-đun (modular benchmark)", replace: "mmRAG giới thiệu một bộ chuẩn mô-đun (modular benchmark)", note: "đồng bộ 'benchmark' = 'bộ chuẩn'" },
  { find: "Tiêu chuẩn mmRAG để đánh giá truy xuất", replace: "Bộ chuẩn mmRAG để đánh giá truy xuất", note: "đồng bộ 'benchmark' = 'bộ chuẩn'" },

  // ── Ngữ pháp / giới từ / nghĩa méo ──
  { find: "thường xem xét tất cả các nguồn truy xuất như nhau", replace: "thường coi tất cả các nguồn truy xuất như nhau", note: "EN 'treat ... equally' = 'coi ... như nhau'" },
  { find: "các hệ thống trả lời câu hỏi của bệnh nhân, các nhà nghiên cứu", replace: "các hệ thống trả lời câu hỏi cho bệnh nhân, các nhà nghiên cứu", note: "patient QA = hỏi-đáp CHO bệnh nhân, không phải 'của'" },
  { find: "bằng chứng hình ảnh có thể được cho trọng số cao hơn khi", replace: "bằng chứng hình ảnh có thể được gán trọng số cao hơn khi", note: "'được cho trọng số' dịch word-by-word 'given weight'" },
  { find: "một truy vấn về tình trạng da có thể cho trọng số cao hơn cho", replace: "một truy vấn về tình trạng da có thể gán trọng số cao hơn cho", note: "'give higher weight' → 'gán trọng số cao hơn'" },
  { find: "Việc gán trọng số có ý thức về phương thức này sẽ phản ánh sát hơn", replace: "Việc gán trọng số nhận biết phương thức này sẽ phản ánh sát hơn", note: "EN 'modality-aware' = 'nhận biết phương thức'" },
  { find: "Các đặc điểm này sau đó sẽ kích thích điều chỉnh trọng số", replace: "Các đặc điểm này sau đó sẽ kích hoạt điều chỉnh trọng số", note: "EN 'trigger' = 'kích hoạt', không phải 'kích thích'" },
  { find: "đã làm nổi lên sự phức tạp", replace: "đã làm nổi bật sự phức tạp", note: "EN 'highlight' = 'làm nổi bật'" },
  { find: "mà không được thể hiện đầy đủ trong tập dữ liệu huấn luyện", replace: "không được đại diện đầy đủ trong tập dữ liệu huấn luyện", note: "EN 'weren't well represented' = 'không được đại diện đầy đủ'" },
  { find: "làm tăng chi phí tính toán có thể không được biện minh trong tất cả các ứng dụng", replace: "làm tăng chi phí tính toán chưa chắc đã tương xứng trong mọi ứng dụng", note: "'may not be justified' dịch word-by-word gây cộc" },
  { find: "điểm độ chính xác dựa trên sự thật chỉ đo lường", replace: "điểm độ chính xác dựa trên tính đúng sự thật chỉ đo lường", note: "EN 'fact-based accuracy' — làm rõ nghĩa" },
  { find: "Những phát triển này chỉ đến các hệ thống truy xuất", replace: "Những phát triển này hướng tới các hệ thống truy xuất", note: "EN 'point toward' = 'hướng tới'" },
  { find: "các hàm suy giảm thời gian hoặc", replace: "các hàm suy giảm theo thời gian hoặc", note: "EN 'time-decay functions'" },
  { find: "chủ động thăm dò các nguồn kiến thức về độ tin cậy và sự liên quan", replace: "chủ động thăm dò các nguồn kiến thức để đánh giá độ tin cậy và mức liên quan", note: "EN 'probe sources FOR reliability' — 'về' sai nghĩa" },
  { find: "Khi dữ liệu huấn luyện bị hạn chế hoặc không đại diện", replace: "Khi dữ liệu huấn luyện bị giới hạn hoặc không đại diện", note: "EN 'limited' = 'bị giới hạn'" },
  { find: "khuếch đại bất kỳ định kiến mà chúng chứa đựng", replace: "khuếch đại bất kỳ định kiến nào mà chúng chứa đựng", note: "thiếu 'nào' sau 'bất kỳ'" },
  { find: "thúc đẩy việc tiếp cận công bằng thông tin và dịch vụ", replace: "thúc đẩy việc tiếp cận công bằng tới thông tin và dịch vụ", note: "thiếu giới từ 'tới' (access to)" },
  { find: "Bài báo SISCON về chatbot cho y học Ayurveda cho cách thức", replace: "Bài báo SISCON về chatbot cho y học Ayurveda chỉ ra cách thức", note: "'shows how' = 'chỉ ra cách thức', không phải 'cho cách thức'" },
  { find: "làm cho các quyết định đánh trọng số minh bạch", replace: "làm cho các quyết định gán trọng số minh bạch", note: "'đánh trọng số' → 'gán trọng số' (lỗi sót)" },
  { find: "A Patient Q A system", replace: "A Patient Q&A system", note: "tên bài báo thiếu '&' — sửa cả bản EN" },
]

function main() {
  const dry = process.argv.includes("--dry")
  const bk = JSON.parse(fs.readFileSync("scripts/tmp/rrf-vi-backup.json", "utf8")) as {
    titleVi: string
    contentVi: string
  }
  let vi = bk.contentVi
  let ok = true
  for (const f of FIXES) {
    const count = vi.split(f.find).length - 1
    if (count !== 1) {
      ok = false
      console.error(`✗ [${count} khớp] ${f.note} :: ${f.find.slice(0, 80)}`)
      continue
    }
    console.log(`✓ ${f.note}`)
    vi = vi.replace(f.find, f.replace)
  }
  if (!ok) {
    console.error("\n— CÓ VÁ KHÔNG KHỚP ĐÚNG 1 CHỖ — KHÔNG XUẤT BẢN —")
    process.exit(1)
  }
  // Guard: heading ## không đổi, không CJK, không "trọng lượng"/"CBNB"/"mớiness" còn sót
  const guards = {
    h2: (vi.match(/^##\s/gm) || []).length,
    cjk: /[\u3400-\u9fff\uf900-\ufaff]/.test(vi),
    leftovers: ["trọng lượng", "CBNB", "mớiness", "đánh trọng", "kiến thức đồ", "chuẩn đoán"].filter((x) => vi.includes(x)),
    lenRatio: vi.length / bk.contentVi.length,
  }
  console.log("\nGUARD:", JSON.stringify(guards))
  if (guards.cjk || guards.leftovers.length > 0 || guards.lenRatio < 0.95) {
    console.error("— GUARD FAIL —")
    process.exit(1)
  }
  if (dry) {
    console.log("\n(DRY-RUN OK —", FIXES.length, "vá, không ghi gì)")
    return
  }
  fs.writeFileSync("scripts/tmp/rrf-vi-fixed.json", JSON.stringify({ titleVi: bk.titleVi, contentVi: vi }, null, 2))
  console.log("\nĐã ghi scripts/tmp/rrf-vi-fixed.json —", FIXES.length, "vá áp dụng.")
}

main()
