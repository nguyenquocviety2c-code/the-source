# ĐỢT 4 — RÀ SOÁT BIÊN TẬP VIÊN TOÀN VĂN, CHƯƠNG 3 (11/12/2026)

Đối chiếu body 4.019 từ (9 mục 3.1-3.9, 84 trích dẫn, 40 nguồn) với 7 bài gốc
(core 14.393 từ / toàn bộ 18.544 từ). Tệp kèm: c3-r4-body.md (dump body),
c3-r4-retention.txt (tỷ lệ), c3-r4-number-raw.txt (rà con số),
c3-r4-retention.mjs / c3-r4-context.mjs / c3-r4-numcheck.mjs / c3-r4-candidate-sources.mjs (script).

## 1. TỶ LỆ GIỮ NGUYÊN LIỆU (đo lại bằng 2 thước)

| Chương | body | core các bài | giữ (core) | toàn bộ từ liệu | giữ (toàn bộ) |
|---|---|---|---|---|---|
| Ch1 | 6.491 | 8.377 (5 bài) | 77,5% | 11.975 | **54,2%** |
| Ch2 | 5.535 | 8.845 (5 bài) | 62,6% | 11.853 | **46,7%** |
| Ch3 | 4.019 | 14.393 (7 bài) | 27,9% | 18.544 | **21,7%** |

Thước "toàn bộ từ liệu" là thước rà ch1/ch2 (ch2 review ghi 46%). CH3 hiện 21,7% —
mục tiêu đợt 5: **~46% × 18.544 ≈ 8.530 từ body → cần khôi phục ~4.500 từ**.
Giãn nở gồm: (a) các khối bị cắt liệt kê ở §2; (b) giãn lại chiều sâu các đoạn
đã giữ nhưng bị nén mạnh (đặc biệt 3.2/3.3/3.5/3.6) — theo chỉ thị TB: nội dung
đầy đủ chiều sâu là trọng tâm, không chẩn độ dài theo chương khác; ~46% là mốc
đối chiếu, sai số ± vài trăm từ chấp nhận được nếu nội dung đáng giữ đã hết.

## 2. DANH SÁCH NỘI DUNG BỊ CẮT ĐÁNG KHÔI PHỤC (worklist đợt 5)

Ưu tiên: C = cao (nội dung mới/chiều sâu rõ), V = vừa, T = thấp. "Vị trí" = mục
body đề xuất ghép. Trích dẫn dự kiến: số cũ = tái dùng đúng số; [BANDIT]/[GOV]
= 2 nguồn mới đợt 5 (xếp số ở §3).

### Bài 1 — RRF (core 2.488)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 1.1 | Biến thể RRF: sửa hàm reciprocal (nhấn mạnh top/chuyển tiếp mượt), RRF thích ứng theo truy vấn/bộ sưu tập, lai RRF + mô hình học (học chiến lược gộp, giữ độ bền rank-based); minh chứng gov-scheme song ngữ — lexical nặng cho truy vấn khớp chính xác, semantic nặng cho truy vấn khái niệm | cuối 3.2 (mục mới "biến thể") | [66] + [GOV] | 230 | C |
| 1.2 | Giới hạn lý thuyết: RRF có thể thua fusion học được khi đủ dữ liệu huấn luyện (nhất là miền chuyên sâu); nhạy thứ tự gộp (nhẹ); thiếu tri thức miền → dẫn dắt sang weighted | 3.2 cuối / mồi 3.3 | [55, 56] | 150 | C |
| 1.3 | Biên giới RRF+KG: STAR-RAG (structure-aware, mở rộng RRF cho truy xuất đồ thị), KG-Anchored RAG (tư liệu hệ thống điện + topic modeling, độ tin cậy chuyên ngành); tương lai: gộp bảng/ dữ liệu có cấu trúc | 3.2 cuối (đoạn ứng dụng) | [6, 41] (đã có sẵn trong sách!) | 200 | C |
| 1.4 | Ví dụ y học "heart attack" ↔ "myocardial infarction" (bổ trợ lexical-dense) | 3.1 | [57] | 50 | V |
| 1.5 | Ví dụ 3 hệ thống TF-IDF/BM25/cosine không so sánh trực tiếp được | 3.1 | [55] | 40 | V |

### Bài 2 — Weighted RRF (core 2.673)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 2.1 | Hướng nghiên cứu: time-decay/recency-score trong trọng số (điện, an ninh mạng, y — tri thức cũ nhanh); tác tử chủ động thăm dò độ tin cậy nguồn; trọng số tự cải thiện theo phản hồi người dùng; đánh giá chuẩn hóa; minh bạch/trách nhiệm giải trình của quyết định trọng số | 3.3 (đoạn hướng đi) | [44, 12, 68, 18, 73] | 350 | C |
| 2.2 | Quản trị rủi ro quá khớp (overfitting): dữ liệu ít/không đại diện → tệ trên truy vấn mới; giảm nhẹ bằng chính quy hóa/thẩm định chéo/ước lượng bất định | 3.3 | [66, 61] | 110 | V |
| 2.3 | Bài toán FMEA công nghiệp: manual quy trình + báo cáo sự cố bổ trợ nhau khi ghép đúng trọng số | 3.3 | [63, 12] | 70 | V |
| 2.4 | Giãn 3 lớp cơ chế: phân tích đặc trưng truy vấn (thuật ngữ kỹ thuật, suy luận nhân-quả, thực thể) → kích hoạt trọng số; KG làm meta-layer chỉ nguồn nhiều liên kết | 3.3 (giãn đoạn có sẵn) | [64, 44] | 90 | V |
| 2.5 | Kịch bản y tế nhiều nguồn (bệnh án + hướng dẫn + văn liệu + hình ảnh; liều → dược điển, tổn thương → atlas) giãn sâu ví dụ có sẵn | 3.3 mở đầu | [61] | 90 | V |
| 2.6 | Ayurveda: quan hệ dược liệu-tính chất-thể tạng (dosha) cần biểu diễn đồ thị; FMEA cần thăm dò đa bước | 3.3 | [62, 64] | 80 | V |

### Bài 3 — Cross-modal RRF (core 1.607)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 3.1 | Đánh giá: bộ benchmark có ground-truth trải nhiều phương thức rất khó xây; đánh giá con người cho tính "hòa hợp" định tính mà metric tự động bỏ sót | 3.4 | [15, 18] | 130 | C |
| 3.2 | Tranh cãi nhiễu/ lệch phương thức: một phương thức yếu có thể kéo sập cả khối gộp (khác với "late fusion bền 1 phương thức hỏng" đã có — nhấn góc nhìn phản biện metric) | 3.4 | [68] | 90 | V |
| 3.3 | Tương lai: tác tử chủ động hỏi làm rõ khi gộp mập mờ; thích ứng cân bằng phương thức bằng meta-learning/few-shot; tiếp cận công bằng, thiết kế dành cho người khuyết tật (accessibility/inclusive) | 3.4 (đoạn hướng đi) | [68, 69, 15] | 150 | V |
| 3.4 | Giãn cơ chế hòa hợp: trích đặc trưng theo phương thức → cross-attention trao đổi biểu diễn → gating học được theo loại truy vấn | 3.4 | [68] | 60 | T |

### Bài 4 — Reranking Paradox (core 1.647)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 4.1 | Giới hạn bộ dữ liệu đánh giá: MSMARCO truy vấn dựng nhân tạo ≠ thực tế; Natural Questions chú thích mâu thuẫn theo người gán → thiên kết quả 2 chiều | 3.6 | [71] | 90 | C |
| 4.2 | Định lượng bất định: thang điểm tin cậy khi rerank; rerank nhẹ trên tập con nhỏ (hybrid initial + lightweight layer) thay đắt đỏ toàn bộ | 3.6 | [71, 75] | 110 | V |
| 4.3 | Giãn cơ chế: ví dụ chú ý "turbine blade defects" (đoạn đúng phần đề cập); phân tích chéo tư liệu tìm cụm bổ trợ (câu trả lời trải nhiều bài); tích hợp tri thức phân tầng | 3.6 | [71, 74] | 120 | V |

### Bài 5 — Hybrid determinants (core 2.777)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 5.1 | Định thức bị bỏ: chỉ số lệ thuộc — hybrid thắng recall, đơn phương có thể thắng precision; dữ liệu huấn luyện: đủ dữ liệu → fusion học được vượt RRF, thiếu dữ liệu → RRF hợp lý hơn | 3.5 | [70, 71] | 150 | C |
| 5.2 | Hướng đi: chọn phương thức thích ứng từng truy vấn (thay gộp cố định); gộp 3 tín hiệu lexical+semantic+cấu trúc qua KG cho đa bước; fusion hiệu quả hơn bằng ML; liên ngôn ngữ (tokenization theo ngôn ngữ, tương đương ngữ nghĩa chéo, embedding đa ngữ) — minh chứng gov-scheme song ngữ | 3.5 (đoạn hướng đi) | [70, 71, GOV, 12] | 250 | C |
| 5.3 | Bền vững theo tiến hóa kho: hiệu quả giữ nguyên qua kích thước/ cấu trúc/ độ phức tạp tài liệu thay đổi → ít tinh chỉnh lại (lợi ích vận hành) | 3.5 | [70] | 60 | V |
| 5.4 | Giãn cơ chế: ví dụ trọng số sai (dense át thuật ngữ pháp lý chính xác); đồng nghĩa/đa nghĩa xử lý bằng vector; kiến trúc song song module hóa | 3.5 | [70, 71] | 120 | V |

### Bài 6 — ColBERT/PLAID (core 1.322)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 6.1 | Giãn KG: CommunityKG-RAG dùng cấu trúc cộng đồng để kiểm chứng sự kiện (bối cảnh rộng hơn quan hệ đôi); KG thực-thể-sự kiện temporal-causal giữ mạch tường thuật | 3.7 | [5, 28] | 90 | V |
| 6.2 | Đánh giá mù mờ: RAG hiện đánh giá end-to-end che khuất vai trò từng thành phần → cần khung granular từng thành phần (mmRAG) | 3.7 | [18] | 50 | V |
| 6.3 | Tương lai: cấu trúc chỉ mục hiệu quả hơn, lượng tử hóa tinh hơn, lai chiến lược | 3.7 | [76, 77] | 40 | T |

### Bài 7 — Listwise (core 1.879)
| # | Nội dung bị cắt | Vị trí | Trích dẫn | Ước từ | ƯU |
|---|---|---|---|---|---|
| 7.1 | Tín hiệu xếp hạng hướng dẫn được: ngoài tương đồng — tính mới (tin tức), đa dạng (nghiên cứu), ý định truy vấn; không đổi kiến trúc, chỉ đổi chỉ lệnh | 3.8 | [3, 78] | 90 | C |
| 7.2 | Kiến trúc tầng bậc (cascade): BM25/vector hẹp tập → rerank đắt trên tập nhỏ; cân bằng chi phí-vận hành theo đặc điểm tư liệu/truy vấn/tài nguyên | 3.8 | [43, 71] | 80 | V |
| 7.3 | Fine-tune theo miền thu hẹp khoảng cách chi phí-giữa-LLM và chuyên dụng (y/luật/tài chính) | 3.8 | [3] | 70 | V |
| 7.4 | Giãn ví dụ cơ chế: climate/crop (ưu tiên tác động cụ thể cây trồng hơn tổng quan); y tế có giám sát vs không giám sát | 3.8 | [3, 78] | 80 | T |

**Tổng mục đích danh ≈ +3.200 từ.** Phần còn lại đến ~8.500: giãn chiều sâu các
đoạn nén (A1 §Foundations/Robustness 3.2, A2 §Advantages 3.3, A5 §Evidence/
Factors 3.5, A4 §Mechanisms 3.6, A7 §Mechanisms 3.8) — mỗi mục bồi thêm ví dụ
và cơ chế theo nguyên văn nguồn, không thêm ý ngoài nguồn.

## 3. NGUỒN MỚI ĐỢT 5 & ĐÁNH SỐ LIÊN QUAN

- **[BANDIT]** Adapting to Non-Stationary Environments: Multi-Armed Bandit Enhanced
  RAG on KGs — AAAI (2025) DOI 10.1609/aaai.v39i12.33380 — mỏ neo: A1 "dynamic
  environments where retrieval system performance may vary over time". CHƯA có trong sách → nguồn mới.
- **[GOV]** Hybrid Retrieval for Government Scheme Search in English and Marathi —
  arXiv (2026) — mỏ neo: A1 gov-scheme case (trọng số lexical/semantic theo loại truy vấn) + A5 đa ngôn ngữ.
  HIỆN ĐANG LÀ **[87] trong khối Chapter 4** (ch4 đã trích) → đợt 5: chuyển mục về khối
  Chapter 3 (nơi xuất hiện đầu tiên), ch4 trích lại số mới.
- STAR-RAG = [6], KG-Anchored RAG = [41]: ĐÃ CÓ trong sách (khối ch1/ch2) → mục 1.3
  khôi phục chỉ tái dùng số cũ, không thêm nguồn.
- Đánh số mới (đợt 5 chốt theo thứ tự xuất hiện trong bản thảo giãn nở): 2 nguồn mới
  ch3 nhận 2 số nối tiếp khối ch3 — cơ cấu khối: [55]-[80] (ch3) + [81]-[95] (ch4).
  Chèn nguồn mới vào khối ch3 → dồn số khối ch4: [81]-[95] → [83]-[97] (nếu [BANDIT]=81,
  [GOV]=82) — đồng bộ: References ch4 (15 mục dồn), body ch4 (mọi trích [81]-[95] → +2),
  Appendix ch4 (chú giải dồn; chú giải [GOV] chuyển về khối ch3). Ghi chú: TB phê duyệt
  biểu "bandit-rag [81] + gov-scheme [82]" — trùng khớp cơ cấu này.
- Tổng toàn sách sau đợt 5: 97 mục liên tục.

## 4. KIỂM LẠI MỌI CON SỐ TRONG BODY (đợt 4)

48 con số khác nhau rà hệ thống (c3-r4-numcheck.mjs). Kết quả:
- **2 lỗi số học — sửa ngay trong đợt 4** (xem c3-r4-patch.mjs):
  1. §3.2 "1/3 + 1/5 + 1/8 ≈ 0.608" — sai số học (đúng = 0,658; và lập luận
     "hơn bài đứng thứ nhất 1 hệ thống" chỉ đúng trong khung k=60). Sửa sang khung k:
     1/63 + 1/65 + 1/68 ≈ 0,046 > 1/61 ≈ 0,016 — vừa đúng số vừa đúng lập luận.
  2. §3.6 "9.5% accuracy drop" — mâu thuẫn nội bộ nguồn (0.385 → 0.352 = rơi 8,6%);
     sửa thành "an 8.6% MRR drop".
  3. §3.6 "O(n×m) in query and document count" → "in query length and document count"
     (nguồn: n = chiều dài truy vấn, m = số tư liệu).
- 3 con số minh họa giữ nguyên (thiết kế phép ví): 0.85 cosine/0.85 min-maxed BM25
  (phát biểu định tính đúng bản chất), 0.9/0.4 (minh họa rank-reversal có thể xảy ra).
- Mọi số khác khớp nguồn: k=60 · 0-25/-1..1 · 34% · 12-28% · 35% · 5-10% · 30%→85% ·
  70%→55% · ~30% ngưỡng lỗi · 0.385/0.352/450ms/85ms/5x · 0.682→0.742/120→380ms ·
  4.000 token · 50-100 ứng viên · 128K.

## 5. HÀNH VĂN & CHUYỂN TIẾP

- Chuyển tiếp ch2→ch3: đuôi ch2 ("Chapter 3 moves one step downstream... fusing and
  reranking the streams") ↔ đầu ch3 ("Chapter 2 closed the query side...") — khớp.
- Chuyển tiếp ch3→ch4: cuối ch3 dẫn "Chapter 4 takes the fused, reranked stream apart
  again — retrieval units, contextual embeddings" — khớp đúng tiêu đề ch4 thực tế
  ("Retrieval Units & Contextual Embeddings").
- Rà toàn văn: không lỗi chính tả/ lặp từ đang thấy; trích dẫn gộp [n, n] đúng quy ước
  thứ tự xuất hiện (kiểm spot [62, 63, 64, 44] đúng). Chỉ 1 chỗ O(n×m) diễn đạt lại (mục 4).

## 6. KẾ HOẠCH

- **Đợt 5 (rà mở rộng, khuôn ch2 +9)**: ghép worklist §2 (+ giãn chiều sâu) vào body
  draft mới; chốt đánh số §3; ghi DB body + References (chèn 2 mục ch3, dồn ch4) +
  Appendix (chú giải ch3 +2, chú giải ch4 dồn, chú giải [GOV] chuyển khối); cập nhật
  key-map bảng số; chạy verify.
- **Đợt 6 (chốt chương)**: c3-final-verify tổng thể + xuất bản thử PDF/EPUB; commit
  "rà soát chương 3"; push 2 repo public + backup private; báo cáo.
