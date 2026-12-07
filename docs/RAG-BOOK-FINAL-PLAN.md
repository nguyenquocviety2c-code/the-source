# DANH SÁCH ĐỀ TÀI CHỐT — HOÀN THIỆN SÁCH "BẢN ĐỒ CÁC HỆ THỐNG RAG HIỆN ĐẠI"

Ngày chốt: 06/12/2026 · Theo chỉ thị TB cùng ngày:
(1) chỉ đưa vào sách những đề tài thật sự cần thiết — đủ để sách xứng đáng với tiêu đề;
(2) Bảo mật RAG tách hẳn thành chương riêng;
(3) lập file .md này là danh sách ĐẦY ĐỦ & DUY NHẤT các đề tài sẽ hoàn thiện mọi khía cạnh
của các chương; đề tài nào nằm ngoài danh sách KHÔNG còn thuộc cuốn sách.

Tiền trào: `docs/RAG-BOOK-COVERAGE-GAPS.md` (rà độ bao phủ 29/11–02/12 — 29 charter
lấp hố 22 hệ đã xử lý xong). File này KẾ THỪA mạch đó và CHỐT lại toàn bộ.

---

## 1. Nguyên tắc chốt

1. **Sách là bản đồ quyết định, không phải cookbook** (chốt biên tập 29/11 — mục I
   file tiền trào): mỗi bài giữ khuôn nguyên lý → hiện thực trong THE SOURCE → khi nào chọn.
2. **Nền đã đủ dày**: 52 bài hoàn tất (51 đăng + 1 approved Proposition ch3) phủ 22 hệ
   trọng tâm + trục series gốc; 2 bài chờ Cổng 2 (RAGS-07 → ch5, RAGS-11 → ch3)
   + 4 bài a2 đang viết theo angle TB duyệt (Step-Back ch1, DSPy ch8, GPTCache ch6,
   Tiền sử RAG ch0).
3. **Chỉ bổ sung KHÍA CẠNH mà chương đã hứa trong mô tả nhưng chưa có bài** — không
   tăng mật độ cho trục đã có sẵn bài (ch2 đã 7 bài, ch4 đã 11 bài, ch6 đã 10 bài).
4. **Backlog Cổng 1 thuộc sách (115 charter) đều là biến thể chéo của trục đã có bài**
   (đối chiếu từng câu hỏi với 52 bài hoàn tất — mục F.1 file tiền trào từng kết luận
   ~40% dư thừa; nay nền dày hơn nữa). → Gỡ 113/115 khỏi sách (giữ 2 charter lấp đúng
   khía cạnh còn trống). Charter bị gỡ KHÔNG mất — vẫn chờ Cổng 1 như đề tài thường
   (bookId=null); TB duyệt lúc nào thì viết bài thường, không tự vào sách.
5. **Ý tưởng bổ sung chỉ tạo ở chỗ cả Cổng 1 lẫn module Ý tưởng đều trống** (quét
   303 ý tưởng đang mở trước khi tạo — thấy điều tra 06/12 trong git commit).

## 2. Chương mới 9 — BẢO MỆT RAG (tách theo chỉ thị TB 06/12)

- **Lý do tách**: bảo mật RAG là khía cạnh chưa được CHƯƠNG NÀO của sách khai thác
  (lỗ hổng duy nhất ở tầm cả cuốn — điều tra 06/12), đủ rộng cho 3 mảnh riêng:
  tấn công kho tri thức, tấn công quyền riêng tư, chuỗi phòng thủ & red-team.
- **Vị trí**: chương cuối (order 9) — khép sách bằng trục "vận hành an toàn" sau đo lường.
- **Mô tả chương** (lưu trong DB): nhiễm độc kho tri thức (corpus poisoning), lệnh chèn
  qua tài liệu truy xuất (indirect prompt injection), rò rỉ riêng tư và suy luận thành viên
  (membership inference), chuỗi phòng thủ nhiều lớp và cách red-team trước khi ra mắt —
  mọi bài đối chiếu với luồng ingest + factcheck 2 tầng của toà soạn.
- Sách cập nhật: subtitle + description đổi "8 chương" → **"9 chương"** (kèm bảo mật);
  mô tả chương 2 bỏ câu "Nhiều ý tưởng đang chờ thuộc chương này" (hết hiệu lực).

## 3. DANH SÁCH CHỐT — 12 đề tài bổ sung (đều chờ Cổng 1, đã gán sẵn chương)

| # | Chương | Mã charter | Đề tài (câu hỏi nghiên cứu rút gọn) | Nguồn |
|---|---|---|---|---|
| 1 | 9 Bảo mật | IDEA-2026-12-17 | Corpus poisoning + lệnh chèn qua tài liệu (prompt injection): phát hiện & cô lập thế nào, lớp phòng thủ nào đáng chi phí | ý tưởng tạo 06/12 |
| 2 | 9 Bảo mật | IDEA-2026-12-8 | Rò rỉ riêng tư & suy luận thành viên (membership inference): cơ chế rò rỉ qua truy vấn/trích dẫn/ghi nhớ, lớp ngăn chặn được tới đâu | ý tưởng tạo 06/12 |
| 3 | 9 Bảo mật | IDEA-2026-12-9 | Chuỗi phòng thủ nhiều lớp (vetting nguồn — isolation — lọc đầu ra): mỗi lớp chặn tấn công gì, chi phí vs thiệt hại, red-team trước ra mắt | ý tưởng tạo 06/12 |
| 4 | 0 Bản đồ tiến hoá | IDEA-2026-12-10 | Trục phân loại kiến trúc RAG 2023–2026 (theo cấu trúc tri thức / cơ chế kiểm soát / điểm can thiệp) — mảnh khung sườn chương mở đầu, 0 charter chờ | ý tưởng tạo 06/12 |
| 5 | 0 Bản đồ tiến hoá | IDEA-2026-12-11 | Bản đồ quyết định khi nào dùng RAG vs fine-tune vs long-context vs agentic — ngưỡng chuyển tiếp theo tổ hợp tín hiệu chi phí–chất lượng–độ tươi | ý tưởng tạo 06/12 |
| 6 | 1 Biến đổi truy vấn | IDEA-2026-12-12 | Query decomposition / multi-query: khi nào phân rã câu hỏi thắng truy vấn nguyên vẹn / rewrite / HyDE, chi phí multi-query đáng trả ở đâu | ý tưởng tạo 06/12 |
| 7 | 3 Đơn vị retrieval | IDEA-2026-12-13 | So sánh chiến lược phân đoạn (fixed / semantic / recursive / late chunking / contextual): tối ưu theo loại tài liệu, sai số biên giới | ý tưởng tạo 06/12 |
| 8 | 5 Tự phản tư | IDEA-2026-12-14 | Hiệu chuẩn độ tin cậy + selective abstention (verbalized confidence, entropy token): khi nào truy xuất lại / từ chối trả lời, tái phân bố lỗi | ý tưởng tạo 06/12 |
| 9 | 5 Tự phản tư | IDEA-2026-11-31 | Hallucination qua cấu trúc retrieval: rerank + hybrid search + LLM-generated docs giảm ảo giác bằng cơ chế nào | backlog Cổng 1 (giữ lại) |
| 10 | 6 Router & Agentic | IDEA-2026-11-75 | Adaptive retrieval depth theo độ phức tạp câu hỏi: đo "độ phức tạp" tự động, trần đáng trả ở quy mô lớn | backlog Cổng 1 (giữ lại) |
| 11 | 8 Đo lường | IDEA-2026-12-15 | Regression testing cho pipeline retrieval: chốt tập tín hiệu (drift phân phối, metric thành phần, embedding kho) phát hiện suy giảm âm thầm | ý tưởng tạo 06/12 |
| 12 | 8 Đo lường | IDEA-2026-12-16 | Tự dựng golden set thực hành: đánh đổi độ phủ / tính đại diện / chi phí chú thích, cỡ mẫu nhỏ nhất phát hiện khác biệt kiến trúc | ý tưởng tạo 06/12 |

Ghi chú nguồn: "ý tưởng tạo 06/12" = tạo qua module Ý tưởng (origin tb) rồi bấm
"Đã thành đề tài" gán vào sách + chương — quy trình chuẩn app, không đụng DB tay.
2 charter backlog được GIỮ lại vì lấp đúng khía cạnh chương hứa mà chưa có bài
(ch6 "adaptive depth" · ch5 "hallucination detection") — 113 charter còn lại của
backlog đã gỡ khỏi sách ngày 06/12 (xem nguyên tắc 4).

## 4. Phân bổ theo chương — trước / sau khi hoàn tất danh sách

| Chương | Đã đăng | Chờ Cổng 2 / approved / đang viết theo angle | Bổ sung (danh sách chốt) | Mục tiêu |
|---|---|---|---|---|
| 0 Bản đồ tiến hoá | 3 | + Tiền sử RAG (angle — đang viết) | 2 (stt 4, 5) | 6 |
| 1 Biến đổi truy vấn | 4 | + Step-Back a2 (angle — đang viết) | 1 (stt 6) | 6 |
| 2 Fusion & Rerank | 7 | — | 0 (đã đủ dày) | 7 |
| 3 Đơn vị retrieval | 6 | + Proposition (approved) · RAGS-11 (chờ Cổng 2) | 1 (stt 7) | 9 |
| 4 Cây tóm tắt & đồ thị | 11 | — | 0 (dày nhất sách) | 11 |
| 5 Tự phản tư & sửa lỗi | 6 | + RAGS-07 (chờ Cổng 2) | 2 (stt 8, 9) | 8 |
| 6 Router & Agentic | 10 | + GPTCache a2 (angle — đang viết) | 1 (stt 10) | 11 |
| 8 Đo lường | 4 | + DSPy a2 (angle — đang viết) | 2 (stt 11, 12) | 7 |
| 9 Bảo mật (MỚI) | 0 | — | 3 (stt 1, 2, 3) | 3 |
| **TỔNG** | **51** | **7** (2 Cổng 2 · 1 approved · 4 angle) | **12** | **~70** |

(Bài đang viết theo angle sẽ vào chương tương ứng khi qua Cổng 2 — book-assignment
tự gán theo chủ đề; 2 bài chờ Cổng 2 đã gán sẵn chương: RAGS-07 → ch5, RAGS-11 → ch3.)

## 5. Cơ chế thực thi & trình tự duyệt đề nghị

1. **12 charter đã ở Cổng 1** (status pending_gate1, bookId + chapterId gán sẵn).
   TB duyệt từng charter tại Hàng chờ → pipeline research → viết → chấm → Cổng 2
   **DỪNG chờ TB duyệt tay** (quy tắc a từ 30/11 — không tự đăng).
2. **Trình tự đề nghị**: ch9 Bảo mật trước (3 charter — chương mới trống hoàn toàn;
   1 là tấn công kho, 2-3 phòng thủ/quyền riêng tư) → ch0 (2 charter khung sườn:
   taxonomy cho bản đồ + decision map) → ch1/ch3 (2 charter mảnh đơn lẻ) → ch5/ch6/ch8.
3. Mỗi lần duyệt Cổng 1 một charter, pipeline tự chạy vòng đủ (30–90 giây) như
   thường lệ; ngân sách LLM 40 lượt/đề tài mặc định.
4. **Chống lặp 3 tầng (FIX 06/12) đang bảo vệ danh sách này**: đề tài đã có bài hoàn
   tất không tự viết thêm (trừ khi TB đặt câu hỏi/góc mới); bài mới so cosine embed
   ≥ 0.86 với bài cùng đề tài bị xoá nháp; cảnh báo kiểm định cơ khí ≥ 2 → tự revision.
5. Dọn dẹp kèm theo (cùng ngày chốt): xoá 3 bài a2 trùng mù (FLARE, Reranking Paradox,
   Evaluation Gap — không cấu hình TB); GIỮ 4 bài a2 theo angle TB ("Nếu dựng thật,
   bắt đầu từ đâu" — Step-Back, DSPy, GPTCache, Tiền sử RAG) tiếp tục dòng chảy bình
   thường; gán sẵn chương cho 2 bài chờ Cổng 2 (RAGS-07 → ch5, RAGS-11 → ch3).

## 6. Bảng theo dõi (cập nhật khi có tiến độ)

| Mã | Chương | Trạng thái | Ghi chú |
|---|---|---|---|
| IDEA-2026-12-17 | 9 | chờ Cổng 2 | corpus poisoning + prompt injection — 07/12: bài 2749 từ, điểm 9.3, cover + VI cache đủ |
| IDEA-2026-12-8 | 9 | chờ Cổng 2 | quyền riêng tư + membership inference — 07/12: bài 3876 từ, điểm 10, cover đủ; VI hồi phục qua vòng tự phục hồi sau bão 429 |
| IDEA-2026-12-9 | 9 | chờ Cổng 2 | phòng thủ nhiều lớp — 07/12: bài 2539 từ, điểm 10, cover minh hoạ tay (content filter lượt 1); VI hồi phục qua vòng tự phục hồi |
| IDEA-2026-12-10 | 0 | chờ Cổng 2 | taxonomy — 06/12: bài 2411 từ, điểm 8.93 |
| IDEA-2026-12-11 | 0 | chờ Cổng 2 | decision map — 06/12: bài 2038 từ, điểm 9.2 |
| IDEA-2026-12-12 | 1 | chờ Cổng 2 | query decomposition — 06/12: bài 1894 từ, điểm 9.33 |
| IDEA-2026-12-13 | 3 | chờ Cổng 2 | so sánh chunking — 06/12: bài 2476 từ, điểm 8.77, cover + VI đủ |
| IDEA-2026-12-14 | 5 | chờ Cổng 2 | hiệu chuẩn + abstention — 06/12: bài 4412 từ, điểm 8.5, cover + VI đủ |
| IDEA-2026-11-31 | 5 | chờ Cổng 2 | hallucination — 06/12: bài 3449 từ, điểm 9.07, cover + VI đủ |
| IDEA-2026-11-75 | 6 | chờ Cổng 2 | adaptive depth — 06/12: bài 2623 từ, điểm 10, cover + VI cache đủ (cover hồi phục vòng 5 sau bão 429) |
| IDEA-2026-12-15 | 8 | chờ Cổng 2 | regression testing — 06/12: bài 2707 từ, điểm 9.2, cover + VI cache đủ |
| IDEA-2026-12-16 | 8 | chờ Cổng 2 | golden set — 06/12: bài 1757 từ, điểm 9.2, cover + VI cache đủ (fix-vi hồi phục sau bão 429) |

---
Chốt bởi TB 06/12/2026 · Điều hành thực thi: agent (script `scripts/tmp/curate-book-final.ts`
— mọi thao tác qua API app: tạo chương/chuyển ý tưởng/gán chương/gỡ backlog theo đúng
nút TB bấm trong UI; script dọn bài trùng: `scripts/tmp/cleanup-dup-orphans.ts`).
