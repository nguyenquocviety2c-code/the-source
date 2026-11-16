# SERIES — Bản đồ các hệ thống RAG hiện đại (ngoài RAG / GraphRAG / LightRAG / LazyGraphRAG)

Ngày: 16/11/2026 — Trạng thái: kế hoạch, chờ TB chọn phạm vi bài mở màn.

Mục tiêu series: bạn đọc đi từ "biết 4 cái tên" sang "có bản đồ đầy đủ" các hệ thống/nhóm kiến trúc
RAG 2022–2026, mỗi hệ đều được đối chiếu với THỰC TẾ vận hành của THE SOURCE (kho ~1.300 nguồn,
Hybrid GraphRAG + Agentic Verifier) — không review paper suông.

## 1. Danh sách hệ thống (bản đồ)

### Họ A — Tiến hoá pipeline (nâng cấp dần từ naive RAG)
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| Advanced/Modular RAG | Gao et al. 2023 (survey) | Taxonomy: pre-retrieval → retrieval → post-retrieval thay vì 1 cục | Đã áp dụng (lexical + trust filter là post-retrieval) |
| HyDE | Gao et al. 2023 | Sinh "tài liệu giả định" từ câu hỏi rồi embed tài liệu đó để tìm | Chưa — ứng viên P1 (query rewrite CRAG-lite gần giống) |
| Query2doc / Step-back | Wang et al. 2023 / Zheng et al. 2023 | Mở rộng query bằng prompt; "step back" hỏi khái niệm rồi tra | Chưa |
| RAG-Fusion | Raudaschl 2023 | Nhiều query biến thể → gộp bằng RRF (k=60) | ĐANG DÙNG — RRF fuse source-level, k=60 (P0) |

### Họ B — Mô hình retrieval thế hệ mới
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| ColBERT / late interaction | Khattab 2020; v2 + PLAID 2022 | Embed theo token, chấm match maxsim ở truy vấn — mượt hơn 1 vector/đoạn | Chưa (chi phí lưu trữ cao — bài phân tích đánh đổi) |
| Contextual Retrieval | Anthropic 09/2024 | Prefix ngữ cảnh vào đoạn văn trước khi embed + BM25 | ĐANG DÙNG — prefix `[domain · venue · năm] label — abstract` + re-embed toàn kho (P0) |
| Late chunking | Jina AI 2024 | Embed tài liệu DÀI trước, cắt chunk sau — giữ ngữ cảnh xuyên chunk | Chưa — ghi nhận như phương án P2+ |
| ColPali | Faysse et al. 2024 | Late interaction trên ảnh trang (PDF scan) — multimodal | Ngoài phạm vi (không có corpus scan) |

### Họ C — Cấu trúc phân cấp & đồ thị bổ sung
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| RAPTOR | Sarthi et al. 2024 | Cây tóm tắt phân cấp: cụm → tóm tắt đệ quy → tra mọi tầng | ĐANG DÙNG dạng mini-RAPTOR 2 tầng (digest domain) |
| HippoRAG / HippoRAG 2 | Gutiérrez et al. 2024/2025 | Mô phỏng hippocampus: KG + Personalized PageRank làm "memory index" | Không dùng nguyên mẫu — KG path mode 2-hop là họ hàng gần |
| SiReRAG | Chen et al. 2024 | Multi-granularity: unit / collapsing / semanticTriple — tự thông tin tăng dần | Chưa — tham chiếu khi mở rộng digest tầng 3 |

### Họ D — Agentic RAG & tự sửa sai
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| Self-RAG | Asai et al. 2023 | Train LLM phát reflection token: có cần retrieve? đoạn có đáng tin? câu trả lời có được hỗ trợ? | Ý tưởng tại chỗ: verifier đóng vai trò phê bình, không cần train |
| CRAG | Yan et al. 2024 | Grader đánh retrieval → đúng/déjà sai → sửa bằng web search + rewrite query | ĐANG DÙNG dạng CRAG-lite (gộp grader + rewrite, ≤2 vòng) |
| Adaptive-RAG | Jeong et al. 2024 | Router phân loại độ phức tạp câu hỏi → nhánh no-retrieval / single / multi-hop | ĐANG DÙNG dạng Tier 0 soft-router theo type mô tả/nhân quả/dự báo |
| FLARE | Jiang et al. 2023 | Sinh đến đâu, đo "độ tự tin" đến đó — chủ động retrieve khi sắp bịa | Chưa — viết bài so sánh với budget cap của researcher |
| IRCoT / Self-Ask | Trivedi 2023 / Press 2022 | Xen kẽ retrieval ↔ chain-of-thought; tự tách câu hỏi thành câu con | Dạng gần: rewrite 2 vòng của CRAG-lite |

### Họ E — Deep Research & agentic search (2025+)
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| Deep Research | OpenAI 02/2025, Google 12/2024 | Agent duyệt web hàng chục phút, tổng hợp báo cáo có trích dẫn | Đối chiếu: pipeline nhiều vai (scout→researcher→writer→factcheck) là phiên bản giới hạn budget |
| Search-o1 | Li et al. 2025 | Reasoning model + tập lệnh检索: pause-reason-search-resume | Chưa — thuộc P3 nếu mở agentic verifier |
| ITER-RETGEN / Speculative RAG | Shao 2023 / Wang 2024 | Vòng lặp retrieve–generate–re-retrieve; модель nhỏ draft, model lớn verify | Factcheck pipeline là biến thể verify |

### Họ F — Bộ nhớ dài hạn (memory as a service)
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| MemGPT → Letta | Packer et al. 2023 | "Hệ điều hành bộ nhớ": context chính + context phụ, tự page in/out | Không dùng — không có multi-turn người dùng |
| Mem0 | Chhikara et al. 2024/2025 | Bộ nhớ agent phân tầng (đàm thoại → phiên → dài hạn) có extraction pipeline | Không dùng (cùng lý do) |
| Zep / Graphiti | Zep 2024/2025 | Temporal knowledge graph làm bộ nhớ — sự kiện gắn mốc thời gian | Gần với ý tưởng GraphNode + pubDate, không có biên độ thời gian |

### Họ G — Đơn vị retrieval đặc thù
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| LongRAG | Jiang et al. 2024 | Tra theo ĐƠN VỊ DÀI (cả chương/30k token) — giảm nhu cầu chunking khéo | Phản đề thú vị: chúng tôi tra theo source + digest |
| TableRAG | Chen et al. 2024 | Schema-aware: tra schema/bảng trước, ô dữ liệu sau | Không dùng — corpus không có bảng |
| StructRAG | Li et al. 2024 | Lựa chọn cấu trúc hoá (bảng/đồ thị/catalog) theo loại câu hỏi rồi extract | Đối chiếu trực tiếp với Tier 0 router của chúng tôi |
| MuRAG / multimodal RAG | Chen 2022, CLIP-based 2023–25 | Cross-modal retrieval (ảnh ↔ văn bản) | Ngoài phạm vi MVP |

### Họ H — Tối ưu end-to-end & vận hành
| Hệ | Nguồn/Năm | Ý tưởng cốt lõi | THE SOURCE |
|---|---|---|---|
| DSPy | Khattab et al. 2023/2025 | Lập trình pipeline thay vì viết prompt tay; compile theo metric | Ứng viên P3: golden set chính là "training set" cho DSPy-style tuning |
| GPTCache / semantic cache | Fu et al. 2023 | Cache kết quả theo embedding query — tiết kiệm tiền | Dùng dạng thủ công: cache embed 256 câu ở retrieval.ts |
| LlamaIndex / LangGraph / Haystack | framework 2023–25 | Lớp khung: connector + router + đánh giá sẵn | Tự viết — bài viết "tự xây vs framework" |
| RAGAS / TruLens / ARES | 2023–24 | Đánh giá tự động: faithfulness, answer relevance, context precision | ĐANG DÙNG cách riêng: golden set 80 câu + qrels + LLM-as-judge + relevance@6 |

## 2. Cấu trúc series đề xuất (13 bài)

Mỗi bài: 1 hệ chính + 2–3 hệ vệ tinh, khuôn 3 lớp: (1) nguyên lý & bài báo gốc,
(2) hiện thực hoá trong THE SOURCE (code/config thật), (3) khi nào nên chọn hệ này.

| # | Bài | Hệ chính | Hệ vệ tinh | Cherry từ THE SOURCE |
|---|---|---|---|---|
| 0 | Bản đồ tiến hoá RAG 2020–2026 | Advanced/Modular RAG | taxonomy | Kiến trúc 4 tầng tổng quan |
| 1 | Sửa ở ĐẦU VÀO: query | HyDE | Query2doc, Step-back | Đối chiếu với rewrite CRAG-lite |
| 2 | RRF & đa luồng truy vấn | RAG-Fusion | multi-query | RRF k=60 source-level đang chạy thật |
| 3 | Ngữ cảnh hoá embedding | Contextual Retrieval | Late chunking | Re-embed toàn kho 10M token — quá trình thật |
| 4 | Cây tóm tắt | RAPTOR | SiReRAG | mini-RAPTOR 2 tầng + bài học chi phí |
| 5 | Bộ nhớ như não người | HippoRAG 1→2 | Zep/Graphiti | So với KG path mode 2-hop cùng mục đích |
| 6 | Mô hình tự phê bình | Self-RAG | ITER-RETGEN, Speculative RAG | Verifier đóng vai reflection |
| 7 | Sửa sai retrieval | CRAG | (chính là CRAG-lite) | Grader + rewrite gộp 1 call, cap 2 vòng |
| 8 | Router theo độ phức tạp | Adaptive-RAG | StructRAG | Tier 0 theo type mô tả/nhân quả/dự báo |
| 9 | Retrieve chủ động & đa bước | FLARE | IRCoT, Self-Ask | Vì sao chọn budget cap thay vì active loop |
| 10 | Deep Research | OpenAI/Gemini DR | Search-o1 | Pipeline 5 vai = DR có ngân sách |
| 11 | Đơn vị retrieval đặc thù | LongRAG | TableRAG, multimodal | Vì sao chọn source+digest làm đơn vị |
| 12 | Đo đạc & tối ưu | RAGAS/ARES | DSPy | Golden set 80 câu + qrels + shadow mode |

Ưu tiên xuất bản đề xuất: 0 → 2 → 7 → 3 (4 bài đầu dồn vào cái chúng ta ĐANG chạy thật,
độ tin cậy cao nhất) → 5 → 4 → 8 → 12 → 1 → 6 → 9 → 10 → 11.

## 3. Quy tắc viết series
- Mỗi bài 1 hệ chính — không gộp quá 2 hệ lớn (bạn đọc dễ nhớ theo tên).
- Bắt buộc 1 sơ đồ so sánh "hệ này nằm ở tầng nào của pipeline" (dùng lại sơ đồ 4 tầng).
- Mọi con số từ THE SOURCE phải lấy thật từ DB/eval — không bịa ví dụ.
- Song ngữ EN/VI theo chuẩn cổng xuất bản hiện có.
- Bài nào hệ đã dùng thật: nhãn "Case study from production". Bài nào chưa dùng: nhãn
  "Đánh giá & vì sao chưa chọn" — trung thực cả 2 chiều.

## 4. Việc cần chốt trước khi viết
1. TB duyệt cấu trúc 13 bài hoặc cắt còn 8 (0, 2, 3, 5, 7, 8, 10, 12).
2. Chốt kênh: cổng nào nhận series này (1 hay 2 hay cả hai).
3. Nhịp xuất bản: 1 bài/tuần hay 2 bài/tuần.
