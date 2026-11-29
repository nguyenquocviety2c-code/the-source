# RÀ SOÁT ĐỘ BAO PHỦ — "BẢN ĐỒ CÁC HỆ THỐNG RAG HIỆN ĐẠI"

Ngày: 29/11/2026 · Người rà: TB (qua agent) · File: `docs/RAG-BOOK-COVERAGE-GAPS.md`

**Phương pháp:** đối chiếu taxonomy gốc `docs/SERIES-RAG-SYSTEMS.md` (16/11, họ A–H) với thực tế DB:
rà chuỗi tên hệ trong nội dung toàn bộ 34 bài thuộc sách (971k ký tự corpus) + 137 charter
(17 active, 120 chờ Cổng 1). Tiêu chí "được nhắc đến" = có bài riêng hoặc charter riêng về hệ đó.

**Hiện trạng:** 184 trang · 8 chương · 21 bài đã publish · 3 bài đang chờ Cổng 2
(cross-modal RRF, auto-KG error propagation, eval chasm) · 120 charter backlog.

---

## A. CÁC HỆ ĐÃ CÓ BÀI RIÊNG (nền đã chắc)

| Hệ | Chương | Trạng thái |
|---|---|---|
| Advanced/Modular RAG (tiến hoá) | 0 | published |
| HyDE / Query2doc (LLM-generated documents) | 1 | published ×2 |
| RRF (Reciprocal Rank Fusion) + Weighted RRF | 2 | published ×2 |
| Cross-modal RRF (mặt fusion) | 2 | **đang ở Cổng 2** |
| Contextual Retrieval (context-augmented embeddings) | 3 | published |
| LongRAG / đơn vị retrieval (doc-level vs KG) | 3 | published |
| RAPTOR (cây tóm tắt phân cấp) | 4 | published (bài "Hierarchical Retrieval") |
| HippoRAG (memory indexing + PPR) | 4 | published (bài "Hippocampal Memory Indexing") |
| GraphRAG — mặt XÂY DỰNG KG tự động + error propagation | 4 | **đang ở Cổng 2** (bài "The Silent Cascade") |
| Self-RAG (reflection tokens) | 5 | published |
| CRAG (corrective / error mitigation) | 5 | published |
| Adaptive-RAG (complexity routing) | 6 | published |
| FLARE + IRCoT (retrieve chủ động) | 6 | published |
| Deep Research (sparse reading) | 6 | published |
| Đo lường: LLM-as-judge bias + golden set | 8 | published + 1 bài **đang ở Cổng 2** (eval chasm) |

## B. CÁC HỆ ĐÃ CÓ CHARTER CHỜ Ở CỔNG 1 (backlog — KHÔNG tính thiếu)

- **Họ rerank** (~30 charter: IDEA-2, -7, -15, -17, -22, -31, -45, -71, -79, -80, -88, -89, -95, -97, -99, -104, -111…) — nhưng đều viết "rerank" tổng quát, chưa charter nào gọi tên hệ cụ thể (ColBERT, monoT5…)
- **Hybrid search dense+sparse** (IDEA-16, -54, -78, -82, -96, -125)
- **Agentic RAG**: MegaRAG + subgraph retrieval (IDEA-4), KA-RAG (IDEA-21), single-agent consistency (IDEA-102)
- **TruthfulRAG** — conflict resolution (IDEA-18)
- **Multimodal** mặt kiến trúc fusion (IDEA-3, -14, -32, -66, -87, -115)
- **Adaptive retrieval depth** (IDEA-37, -75, -86, -93)
- **Query rewriting trên KG** (IDEA-98)

## C. DANH SÁCH CÁC HỆ CÒN THIẾU — chưa có bài riêng, chưa có charter nào

### C1. Ưu tiên CAO — các trụ cột mà một "bản đồ RAG" bắt buộc phải có

| # | Hệ | Nguồn/Năm | Ý tưởng cốt lõi | Đề xuất chương |
|---|---|---|---|---|
| 1 | **GraphRAG (kiến trúc)** | Microsoft, Edge et al. 2024 | Community summary bằng LLM + truy vấn local/global; KHÁC bài Silent Cascade (mới chỉ mặt xây dựng KG + lỗi lan truyền) — cần bài riêng về chính kiến trúc | 4 |
| 2 | **LightRAG** | Guo et al. 2024 | Đồ thị 2 tầng local+global, chi phí thấp hơn GraphRAG — đúng kiểu app đang chạy (neighbor 1-hop) | 4 |
| 3 | **LazyGraphRAG** | Microsoft 2024 | Fake-data index + summarization lười theo nhu cầu — nhánh tiết kiệm của họ GraphRAG | 4 |
| 4 | **ColBERT / late interaction** (v2, PLAID) | Khattab 2020/2022 | Embed theo token, maxsim khi truy vấn — thay thế 1 vector/đoạn | 2 |
| 5 | **Late chunking** | Jina AI 2024 | Embed tài liệu DÀI trước rồi mới cắt chunk — giữ ngữ cảnh xuyên chunk | 3 |
| 6 | **Họ bộ nhớ dài hạn: MemGPT/Letta, Mem0, Zep/Graphiti** | 2023–25 | Memory-as-a-service: context chính/phụ, page in/out, temporal KG — trục KHÁC HippoRAG (đó là memory index, đây là bộ nhớ hội thoại) | 4–5 |
| 7 | **RAGAS / ARES / TruLens như framework** | 2023–24 | Chương 8 đặt tên RAGAS nhưng 2 bài hiện tại chỉ về bias LLM-judge + golden set — chưa có bài về chính bộ metric (faithfulness, answer relevancy, context precision) | 8 |
| 8 | **Self-Route** | Li et al. 2024 | Route từng query: RAG hay nhét long-context — trục quyết định "có retrieve không" mà Adaptive-RAG (đã có) chưa phủ trọn | 6 |

### C2. Ưu tiên TRUNG BÌNH — vệ tinh đã có trong kế hoạch series gốc nhưng chưa viết

| # | Hệ | Nguồn/Năm | Ghi chú | Đề xuất chương |
|---|---|---|---|---|
| 9 | **DRAGIN** | Su et al. 2024 | Tự phản tư để quyết định KHI NÀO retrieve trong lúc sinh — láng giềng FLARE nhưng trục khác (real-time need) | 6 |
| 10 | **Speculative RAG + ITER-RETGEN** | Wang 2024 / Shao 2023 | Model nhỏ draft → model lớn verify; vòng lặp retrieve–generate–re-retrieve | 5–6 |
| 11 | **Search-o1** | Li et al. 2025 | Pause-reason-search-resume — agentic search cho reasoning model | 6 |
| 12 | **Step-back prompting** | Zheng et al. 2023 | Lùi 1 bậc hỏi khái niệm rồi tra — vệ tinh gốc của ch1 | 1 |
| 13 | **SiReRAG** | Chen et al. 2024 | Multi-granularity units + semantic triple | 4 |
| 14 | **StructRAG** | Li et al. 2024 | Chọn cấu trúc hoá (bảng/đồ thị/catalog) theo loại câu hỏi — đối chiếu trực tiếp router của app | 6 |
| 15 | **KAPING / GNN-RAG / SubgraphRAG** | 2023–24 | Họ KG-RAG: chọn subgraph bằng GNN — backlog chỉ có MegaRAG gần đúng | 4 |
| 16 | **HippoRAG 2** | Gutiérrez et al. 2025 | Bản nâng của HippoRAG (non-parametric continual learning) — bài ch4 đang nói bản 1 | 4 |
| 17 | **Proposition retrieval (Dense X / PROPS)** | Chen et al. 2023 | Đơn vị retrieval = proposition (mệnh đề tự nhiên) | 3 |
| 18 | **DSPy** | Khattab 2023/25 | Lập trình pipeline theo metric, golden set làm "training set" — kế hoạch P3 của app | 8 |

### C3. Ưu tiên THẤP / tùy chọn — tăng độ đầy đủ của "bản đồ"

| # | Hệ | Ghi chú |
|---|---|---|
| 19 | **GPTCache / semantic caching** | Tiết kiệm chi phí — app mới có cache embed câu hỏi |
| 20 | **LlamaIndex / LangGraph / Haystack** | Bài "tự xây vs framework" đã nằm trong kế hoạch gốc, chưa viết |
| 21 | **Nền tảng kinh điển: RAG (Lewis 2020), REALM, FiD, RETRO, kNN-LM, REPLUG** | Đã gói trong bài tổng quan ch0; nếu muốn "bản đồ" có chiều sâu lịch sử thì cần 1 bài riêng "giai đoạn tiền hiện đại" |
| 22 | **Self-Ask / ReAct trong retrieval** | IRCoT đã được nhắc trong bài FLARE; 2 hệ này chưa |

### Đã chủ động LOẠI khỏi phạm vi (quyết định của kế hoạch gốc — giữ nguyên)

- **ColPali** (corpus scan ảnh trang), **TableRAG** (corpus bảng), **MuRAG đầy đủ** (multimodal end-to-end) — toà soạn không có corpus dạng này; mặt multimodal chỉ làm trục fusion (cross-modal RRF, đã ở Cổng 2).

---

## D. PHÁT HIỆN ĐẶC BIỆT KHI RÀ NỘI DUNG (cần lưu ý khi biên tập)

Rà chuỗi trong 34 bài cho thấy các bài viết theo **substance** mà **không gọi tên hệ**:

- `"RAPTOR"` xuất hiện **0/34** bài (bài ch4 nói "hierarchical summary tree")
- `"HippoRAG"` xuất hiện **0/34** bài (bài nói "hippocampal memory indexing" + PageRank)
- `"HyDE"` xuất hiện **0/34** bài — chỉ 1 bài chứa "hypothetical document"
- `"step-back"`, `"self-route"`, `"long-context"`: 0/34

Với một cuốn sách tên **"Bản đồ các hệ thống RAG hiện đại"**, người đọc sẽ tra cứu theo TÊN hệ.
**Khuyến nghị:** ở giai đoạn biên tập, chèn tên hệ chuẩn vào phần mở đầu/mục tương ứng của
mỗi bài (đã có bài riêng nhưng tên hệ không xuất hiện), và đặt tên hệ trong tiêu đề bài
hoặc subtitle chương khi tích luỹ đủ.

## E. KẾT LUẬN

- **Khung 8 chương + 24 bài (21 publish + 3 Cổng 2) phủ được "trục sống" của bản đồ: đủ làm sách, chưa đủ gọi là "toàn bộ các hệ thống RAG lớn".**
- Thiếu hoàn toàn: **8 hệ ưu tiên cao** (mục C1) + **10 hệ trung bình** (C2) + 4 tùy chọn (C3).
- Backlog 120 charter ở Cổng 1 phủ tốt các **chủ đề** (rerank, hybrid, agentic, multimodal) nhưng hầu như **không gọi tên hệ cụ thể** — nếu duyệt tiếp từ backlog, các hệ C1 vẫn không tự được lấp; cần Scout/TB tạo charter mới theo danh sách C1.
- Đường hoàn thiện đề xuất: C1 (8 hệ) → C2 chọn lọc (DRAGIN, Speculative RAG, StructRAG, SiReRAG, HippoRAG 2, step-back) → C3 tùy năng lực.
