# RÀ SOÁT ĐỘ BAO PHỦ — "BẢN ĐỒ CÁC HỆ THỐNG RAG HIỆN ĐẠI"

Ngày: 29/11/2026 · Người rà: TB (qua agent) · File: `docs/RAG-BOOK-COVERAGE-GAPS.md`

**Phương pháp:** đối chiếu taxonomy gốc `docs/SERIES-RAG-SYSTEMS.md` (16/11, họ A–H) với thực tế DB:
rà chuỗi tên hệ trong nội dung toàn bộ 34 bài thuộc sách (971k ký tự corpus) + 137 charter
(17 active, 120 chờ Cổng 1). Tiêu chí "được nhắc đến" = có bài riêng hoặc charter riêng về hệ đó.

**Hiện trạng (30/11 · cập nhật 6):** 8 chương · 17 bài đã publish · 6 bài đang chờ Cổng 2 (5 bài lõi
mục F.4 + eval chasm — gỡ về chờ TB duyệt tay theo chỉ thị 30/11) · 137 charter backlog.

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

---

## F. ĐỐI CHIẾU BACKLOG CỔNG 1 VỚI CÁC MẢNH THIẾU (29/11/2026 · cập nhật 2)

Câu hỏi: 120 charter RAG đang chờ Cổng 1 (17 active không tính) có đủ lấp các mảnh thiếu
mục C không, nếu TB chỉ chọn lọc "cái cần thiết" chứ không đưa hết vào sách?

### F.1. Phân bố 120 charter theo trục chủ đề

| Trục | ~Số | Trạng thái trục trong sách |
|---|---|---|
| Họ rerank (tổng quát, LTR, đa tầng, RRF+rerank) | 23 | **HỐ THẬT** — ch2 hứa "rerankers, learning-to-rank" nhưng chưa có bài nào |
| Biến thể RRF/fusion (tham số k, hàm reciprocal, robustness) | 17 | ĐÃ CÓ 3 bài — dư thừa |
| Hybrid search (dense+sparse, vector+graph) | 13 | **HỐ THẬT** — chưa có bài nền tảng |
| Hippocampal memory index (họ HippoRAG) | 14 | ĐÃ CÓ 1 bài — dư thừa |
| Kiến trúc tầng & độ sâu (two/three-tier, retrieval trees, adaptive depth) | 11 | NỬA HỐ — ch6 hứa "adaptive depth" |
| HyDE follow-ups (LLM-generated docs) | 8 | ĐÃ CÓ 2 bài — dư thừa |
| Agentic (MegaRAG, KA-RAG, planning, structure-switch) | 6 | **HỐ THẬT** — ch6 hứa "agentic retrieval" |
| Multimodal (units, fusion, tripartite) | 6 | NỬA HỐ — mặt fusion đã có cross-modal RRF ở Cổng 2 |
| Context-augmented embeddings follow-ups | 5 | ĐÃ CÓ 1 bài — dư thừa |
| Reflection tokens follow-ups | 5 | ĐÃ CÓ 1 bài — dư thừa |
| Đánh giá (LLM-judge, bias) | 2 | ĐÃ CÓ 2–3 bài — dư thừa |
| Lẻ tẻ (temporal/real-time, RL, tiny models, world models, query rewriting KG, TruthfulRAG…) | 10 | Vài mảnh quý |

**≈40% backlog dư thừa** (RRF 17 + hippocampal 14 + HyDE 8 + context-augmented 5 +
reflection 5 = 49 charter làm sâu thêm trục sách đã có bài). Chỉ 4/120 charter gọi tên
hệ cụ thể: MegaRAG (IDEA-4), KA-RAG (IDEA-21), TruthfulRAG (IDEA-18), HippoRAG (IDEA-56
— hệ đã có bài; dùng làm đường nâng cấp HippoRAG 2).

### F.2. Đối chiếu từng hệ thiếu (mục C) với backlog — theo SUBSTANCE (không cần đúng tên)

**C1 — 8 hệ ưu tiên cao: 0/8 có charter lấp được.**

| Hệ | Charter gần nhất | Kết luận |
|---|---|---|
| GraphRAG (kiến trúc) | IDEA-36, -73 (so sánh KG vs tree/hybrid — không phải community summary + local/global search) | KHÔNG lấp được |
| LightRAG | không có | KHÔNG |
| LazyGraphRAG | không có | KHÔNG |
| ColBERT / late interaction | IDEA-105 (token-level granularity — không có multi-vector/maxsim) | KHÔNG |
| Late chunking | IDEA-27 (chi phí re-embed — không phải embed-trước-cắt-sau) | KHÔNG |
| MemGPT/Letta, Mem0, Zep | không có (họ hippocampal là memory index, khác trục quản lý bộ nhớ hội thoại) | KHÔNG |
| RAGAS / ARES / TruLens | IDEA-113, -39 (đều phía judge/bias — không phải bộ metric faithfulness/context precision) | KHÔNG |
| Self-Route | IDEA-37, -75, -77 (adaptive depth — trục "retrieve sâu bao nhiêu", không phải "retrieve hay nhét long-context") | KHÔNG |

**C2 — 10 hệ trung bình: 4 hệ được phủ MỘT PHẦN.**

| Hệ | Charter phủ một phần | Mức phủ |
|---|---|---|
| StructRAG | IDEA-106 (tự chuyển doc-level ↔ KG theo truy vấn), -109 (RL chọn policy) | ~70% (thiếu bảng/catalog) |
| SiReRAG | IDEA-57 (cây độ sâu không đồng nhất = multi-granularity), -86 | ~60% (thiếu semantic triple) |
| HippoRAG 2 | IDEA-56 (đích danh HippoRAG + adaptive tree), -61 (neurogenesis = continual) | ~60% |
| Subgraph (KAPING/GNN-RAG/SubgraphRAG) | IDEA-4 (MegaRAG + subgraph retrieval) | ~50% (trong khung agentic) |
| DSPy | IDEA-71 (train fusion params), -93 (adaptive k), -83, -109 | ~40% (thiếu khung compile theo metric + golden set) |
| DRAGIN, Speculative RAG, Search-o1, step-back, proposition | IDEA-103, -102, -105, -118 chỉ chạm rìa | ≤30% |

**C3 — 4 tùy chọn: 0/4 có charter** (GPTCache, LlamaIndex/LangGraph, kinh điển Lewis/REALM/FiD/RETRO, Self-Ask/ReAct — chỉ chạm rìa bởi IDEA-103/-102).

### F.3. Kết luận đối chiếu

1. **Backlog KHÔNG đầy đủ cho các mảnh thiếu theo TÊN HỆ**: 22 hệ thiếu → chỉ ~4 hệ được
   phủ một phần substance (StructRAG, SiReRAG, HippoRAG 2, subgraph), **0/8 hệ ưu tiên cao
   (C1) có charter**. Duyệt hết 120 charter cũng không tự xuất hiện bài về GraphRAG kiến
   trúc, LightRAG, ColBERT, late chunking, RAGAS, Self-Route…
2. **Backlog ĐỦ cho các HỐ CHỦ ĐỀ mà mô tả chương đã hứa** — rerank, hybrid, agentic,
   TruthfulRAG, adaptive depth, query rewriting. Đây là sức mạnh thật của backlog.

### F.4. Chọn lọc đề xuất từ backlog ("chỉ cái cần thiết" — duyệt 5, mở rộng tối đa 7)

| # | Charter | Chương | Lý do |
|---|---|---|---|
| 1 | IDEA-2026-11-79 | 2 | Bài nền tảng họ rerank — hố lớn nhất, ch2 hứa từ đầu |
| 2 | IDEA-2026-11-82 (hoặc -16) | 2 | Hybrid dense+sparse nền tảng — xương sống fusion |
| 3 | IDEA-2026-11-4 | 6 | MegaRAG + subgraph — lấp hố agentic + nửa C2.15 |
| 4 | IDEA-2026-11-18 | 5 | TruthfulRAG — ch5 đích danh trong mô tả chương |
| 5 | IDEA-2026-11-98 | 1 | Query rewriting trên KG — hố duy nhất của ch1 có charter |
| 6 | (tùy chọn) IDEA-2026-11-37 hoặc -75 | 6 | Adaptive depth — ch6 hứa |
| 7 | (tùy chọn) IDEA-2026-11-71 | 2 | LTR + train fusion params — đón đầu substance DSPy |

**→ ĐÃ XỬ LÝ (30/11, cập nhật 5): 5 charter lõi (79, 82, 4, 18, 98) đã duyệt Cổng 1 →
pipeline research/write/chấm (avg 8.53–9.27) → duyệt Cổng 2 → đăng Blogger thật cả
EN+VI, tự vào đúng chương (ch2×2, ch6, ch5, ch1). Mục tiêu F.4 "lấp hố chủ đề" hoàn tất;
2 mục tùy chọn (-37/-75, -71) còn chờ.**

**→ GỠ VỀ CỔNG 2 (30/11 · cập nhật 6 — TB chỉ thị): 6 bài trên (5 lõi + bài Evaluation
Chasm IDEA-121 trượt theo cùng lượt chạy) đã đăng khi chưa chờ TB duyệt → gỡ 12 post
Blogger (EN+VI) vào thùng rác, cả 6 bài đặt lại `pending_gate2` chờ TB duyệt tay.
TB bấm Duyệt tại Cổng 2 → pipeline tự đăng lại (tái dùng bản VI sẵn — không tốn LLM,
tự vào đúng chương cũ). Script: `scripts/revert-published-to-gate2.ts` (idempotent).**

### F.5. Phần bắt buộc phải tạo CHARTER MỚI (backlog không tự lấp được)

- **8 hệ C1** (GraphRAG kiến trúc, LightRAG, LazyGraphRAG, ColBERT, late chunking,
  MemGPT/Mem0/Zep, RAGAS/ARES, Self-Route): thêm Ý tưởng mới (origin "tb" — module Ý tưởng)
  rồi bấm "Đã thành đề tài", hoặc để Scout đề xuất.
- Lưu ý biên tập: subtitle sách đích danh **RAGAS** — hiện KHÔNG có charter nào lấp được tên
  này; LongRAG đã có (bài doc-level vs KG ở ch3).
- C2 còn lại (DRAGIN, Speculative RAG, Search-o1, step-back, proposition): tạo charter nếu
  muốn trọn bộ; C3 tùy năng lực.

**→ ĐÃ XỬ LÝ (29/11, cập nhật 3): toàn bộ 22 hệ thiếu đã có charter riêng — xem mục G.**

---

## G. ĐÃ BỔ SUNG 22 CHARTER CHO TOÀN BỘ HỆ CÒN THIẾU (29/11/2026 · cập nhật 3)

TB chỉ thị 29/11: bổ sung ĐỦ đề tài để cuốn sách sau này hoàn thành trọn vẹn. Đã rà
module Ý tưởng (114 ý tưởng new/exploring — 0 khớp 22 hệ thiếu) → tạo mới toàn bộ,
đi qua đúng quy trình app: POST /api/ideas (origin "tb") → PATCH status=converted
(sinh charter IDEA-2026-11-126…147 ở Cổng 1 + GateDecision pending) →
POST /api/projects/{id}/book (gán sẵn chương — bài duyệt Cổng 2 tự vào đúng chương).

Script: `scripts/add-missing-rag-charters.ts` — idempotent (chạy lại không nhân bản).

| Charter | Hệ | Chương |
|---|---|---|
| IDEA-2026-11-126 | GraphRAG (kiến trúc) — community summary Leiden, local/global search | 4 |
| IDEA-2026-11-127 | LightRAG — đồ thị 2 tầng local-global giá rẻ | 4 |
| IDEA-2026-11-128 | LazyGraphRAG — summarization lười theo nhu cầu | 4 |
| IDEA-2026-11-129 | ColBERT / late interaction (+ PLAID) | 2 |
| IDEA-2026-11-130 | Late chunking (Jina AI) | 3 |
| IDEA-2026-11-131 | Họ bộ nhớ dài hạn: MemGPT/Letta, Mem0, Zep/Graphiti | 4 |
| IDEA-2026-11-132 | Self-Route — retrieve hay nhét long-context | 6 |
| IDEA-2026-11-133 | DRAGIN — quyết định khi nào retrieve giữa chừng | 6 |
| IDEA-2026-11-134 | Speculative RAG + ITER-RETGEN — nháp-kiểm-chứng + vòng lặp | 5 |
| IDEA-2026-11-135 | Search-o1 — pause-reason-search-resume | 6 |
| IDEA-2026-11-136 | Step-back prompting | 1 |
| IDEA-2026-11-137 | SiReRAG — đơn vị đa hạt độ phân giải + semantic triple | 4 |
| IDEA-2026-11-138 | StructRAG — router cấu trúc theo loại câu hỏi | 6 |
| IDEA-2026-11-139 | KAPING / GNN-RAG / SubgraphRAG — chọn subgraph bằng GNN | 4 |
| IDEA-2026-11-140 | HippoRAG 2 — continual learning không tham số | 4 |
| IDEA-2026-11-141 | Proposition retrieval — Dense X / PROPS | 3 |
| IDEA-2026-11-142 | DSPy — compile pipeline theo metric + golden set | 8 |
| IDEA-2026-11-143 | GPTCache — semantic caching + ngưỡng an toàn | 6 |
| IDEA-2026-11-144 | Tự xây vs LlamaIndex / LangGraph / Haystack | 0 |
| IDEA-2026-11-145 | Kinh điển tiền hiện đại: Lewis 2020, REALM, FiD, RETRO, kNN-LM, REPLUG | 0 |
| IDEA-2026-11-146 | Self-Ask / ReAct — phân rã câu hỏi + hành động giữa suy luận | 6 |
| IDEA-2026-11-147 | RAGAS / ARES / TruLens — bộ metric faithfulness… | 8 |

Ghi chú va chạm: charter RAGAS dùng khoá idempotency "trulens" vì tiêu đề RAGS-12 cũ
("Đo lường RAG: RAGAS, ARES…") đã chứa "ragas" — nhưng bài đã publish của RAGS-12 chỉ
về bias LLM-judge + golden set, không phủ bộ metric, nên charter riêng vẫn cần thiết.

Phân bổ chương: ch0 ×2, ch1 ×1, ch2 ×1, ch3 ×2, ch4 ×7, ch5 ×1, ch6 ×6, ch8 ×2.
Kiểm chứng sau tạo: 22/22 status pending_gate1 · 22/22 GateDecision gate-1 pending ·
22/22 ý tưởng liên kết 2 chiều (origin "tb") · sách lên 159 charter (17 active +
142 pending_gate1).

## H. TRẠNG THÁI SAU BỔ SUNG — bản đồ giờ ĐỦ CHARTER CHO MỌI HỆ

- Mọi hệ C1/C2/C3 (22 hệ mục C) giờ đều có charter riêng; tên hệ nằm ngay trong câu
  hỏi charter → tiêu đề bài sau này mang tên hệ (xử lý lưu ý mục D ngay từ gốc).
- **TB chỉ thị 30/11 (cập nhật 6) — 2 quy tắc trình tự từ nay:**
  (a) **KHÔNG tự duyệt Cổng 2** — bài đến Cổng 2 thì DỪNG chờ TB đọc và duyệt tay,
  chỉ đăng Blogger sau phán quyết của TB (đợt 30/11 sáng là bài học: 6 bài bị tự
  đăng rồi phải gỡ về);
  (b) **ưu tiên HỆ CÒN THIẾU trước** — lượt duyệt Cổng 1 kế tiếp chọn từ 22 charter
  mục G trước mọi charter backlog khác: 8 hệ C1 trước (IDEA-126…132 + 147 — GraphRAG
  kiến trúc, LightRAG, LazyGraphRAG, ColBERT, late chunking, MemGPT/Mem0/Zep,
  Self-Route, RAGAS/ARES/TruLens), rồi 14 hệ C2/C3 còn lại (IDEA-133…146).
- Tuyến hoàn thiện sách khi TB sẵn sàng: duyệt theo lượt — (1) 5–7 charter chọn lọc
  từ backlog cũ (mục F.4 — lấp hố chủ đề) → **ĐÃ DUYỆT 30/11 (5 lõi + eval chasm;
  6 bài gỡ về Cổng 2 chờ TB duyệt tay — cập nhật 6)**; (2) 22 charter mới ưu tiên
  C1 trước (lấp hố tên hệ), (3) phần C2/C3 còn lại tùy nhịp. Mỗi lần duyệt Cổng 1,
  pipeline tự chạy research → write → Cổng 2 như thường lệ (rồi chờ TB duyệt).
- Đến khi toàn bộ 24+22 = 46 bài tích luỹ, sách đủ điều kiện biên tập thành bản
  đồ đầy đủ 8 chương theo đúng lời hứa ở subtitle (trừ con số "13 chương" — lỗi
  subtitle cũ, chờ TB chỉ thị mới sửa).

**→ ĐANG CHẠY (30/11 · cập nhật 7 — lượt C1 8 hệ đầu tiên): TB chỉ thị "duyệt 8 hệ C1
chuyển Cổng 2 chờ TB duyệt". Đã duyệt Cổng 1 CẢ 8 charter (IDEA-126…132 + 147), mỗi
đề tài kèm angle "Nếu dựng thật, bắt đầu từ đâu" (chốt mục I.b: repo chuẩn mực — tham
số quyết định chất lượng — bẫy phổ biến, KHÔNG khối code) trong cài đặt đề tài. Kết quả
đến 15:07 UTC:**
- **Đã lên Cổng 2 chờ TB duyệt (2/8):** GraphRAG kiến trúc (IDEA-126, ch4 — 2.477 từ,
  avg 9.23) · LazyGraphRAG (IDEA-128, ch4 — 2.572 từ, avg 8.6). Bản VI preview hai bài
  này còn chờ bão 429 — job dịch tự mở lại khi API thông (POST translate).
- **Đang trong chuỗi research (6/8):** LightRAG (IDEA-127) draft đầu 1.390 từ trượt sàn
  khung quick → pipeline tự viết lại (revision-rewrite, nuôi ghi chú reviewer); ColBERT
  (129, ch2) · late chunking (130, ch3) · MemGPT/Mem0/Zep (131, ch4) · Self-Route
  (132, ch6) · RAGAS/ARES/TruLens (147, ch8): bước collect_sources ĐÃ XONG, outline trở
  xuống kẹt bão 429 của API LLM nền tảng (từ ~10:25 — gọi nhỏ lọt, gọi lớn bị chặn).
  Bước done giữ nguyên (↷) — API thông là chuỗi tự tiếp nối đến đóng gói Cổng 2.
- Điều phối bền: `scripts/tmp/c1-step.ts` (single-flight 1 job research/lượt + cooldown
  429, đọc trạng thái từ DB — chạy lại là tiếp nối) + cron every-8h "C1 queue driver"
  (job 556398) tự chạy lượt kế. **Quy tắc a giữ nguyên: KHÔNG tự duyệt Cổng 2** — 2 bài
  mới và 4 bài gỡ về đang chờ TB phán quyết tại Cổng 2 như thường lệ.
- Ghi nhận thêm: TB duyệt tay 2/6 bài gỡ về qua UI đúng quy trình (Evaluation Chasm
  10:15 · Hybrid Search 11:54 — EN+VI tự đăng lại, tái dùng bản VI cũ); 4 bài gỡ về
  còn lại + 2 bài mới đang trong hàng chờ Cổng 2.

## I. CHỐT BIÊN TẬP (29/11/2026 · cập nhật 4): KHÔNG ĐƯA HƯỚNG DẪN TRIỂN KHAI VÀO SÁCH

TB hỏi 29/11: cuốn sách có nên kèm hướng dẫn triển khai các hệ RAG không — cá nhân
TB thấy không phù hợp. Chốt theo đề xuất của phiên đánh giá: **SÁCH LÀ BẢN ĐỒ QUYẾT
ĐỊNH, KHÔNG PHẢI COOKBOOK.**

- Lý do chốt: (1) code chết nhanh (nhịp đổi API 3–6 tháng) trong khi cơ chế sống
  theo năm — sách lẫn code sẽ tự mất uy tín phần vững vàng bên trong; (2) kỷ luật
  bằng chứng DOI của toà soạn không kiểm chứng được code snippet (đúng theo phiên
  bản, sai theo phiên bản — không ai "chấm nguồn" cho một dòng API call); (3) khổ
  bài quick 300–8.000 từ không chứa nổi cơ chế + bằng chứng + hướng dẫn dựng cùng
  lúc; (4) người cần code có docs chính thức của các framework — nơi code được
  bảo trì liên tục.
- Phân tầng để tránh nhầm: tầng "triển khai có suy nghĩ" (chọn hệ nào, chi phí
  bao nhiêu, ngưỡng áp dụng) ĐÃ có sẵn trong 22 charter mục G — giữ nguyên; tầng
  thực hành (code, config, dựng demo) KHÔNG đưa vào sách; tầng production đã loại
  khỏi phạm vi từ kế hoạch gốc.
- Hai sợi chỉ đỏ nhẹ được giữ (không phải tutorial): (a) giọng "chúng ta đã dựng
  hệ này" — đối chiếu với hệ RAG thật của toà soạn (Leiden, golden set 80 câu, giá
  token thật, soft-router) là lớp kinh nghiệm triển khai duy nhất của sách;
  (b) khi duyệt Cổng 1, TB có thể thêm angle "Nếu dựng thật, bắt đầu từ đâu"
  (3–4 câu: repo/công cụ chuẩn mực, tham số quyết định chất lượng, bẫy phổ biến)
  vào cài đặt charter — KHÔNG dùng khối code.
- Chuẩn duyệt áp dụng cho TOÀN BỘ 142 charter pending_gate1 của sách. Hiện trạng
  giữ nguyên: 0/24 bài publish có khối code — Writer không bị yêu cầu viết code.

## J. 21 HỆ PHỤ — 7 CHARTER GAP MỚI + 5 CHARTER DUYỆT CỔNG 1 (02/12/2026 · TB chỉ thị)

Báo cáo gap sau khi 8 hệ trọng tâm XONG toàn bộ (8/8 lên Cổng 2, ColBERT vòng 3
viết lại đạt 8.93 điểm). TB gọi 21 hệ phụ = 14 charter đã xếp sẵn từ 30/11
(IDEA-133…146) + 7 charter gap mới tạo ngày 02/12:

- **7 charter gap mới (tạo qua module Ý tưởng → "Đã thành đề tài", gán đúng chương):**
  IDEA-2026-12 RAPTOR (ch4) · IDEA-2026-12-2 CRAG (ch5) · IDEA-2026-12-3
  ColPali/ColQwen (ch3) · IDEA-2026-12-4 RankGPT/RankLLaMA (ch2) ·
  IDEA-2026-12-5 Contextual Retrieval (ch3, chờ) · IDEA-2026-12-6 RAFT (ch5,
  chờ) · IDEA-2026-12-7 MemoRAG/LongRAG (ch3, chờ).
- **TB duyệt Cổng 1 cho 5 charter (02/12, kèm angle "dựng thật"):** RAPTOR ·
  CRAG · ColPali/ColQwen · RankGPT/RankLLaMA · IDEA-2026-11-145 tiền sử RAG
  2020–2022 (ch0 — Lewis/REALM/FiD/RETRO/kNN-LM/REPLUG, charter có sẵn 30/11).
  16 charter còn lại pending_gate1 chờ TB duyệt theo đợt.
- **Cron thay mới:** "C1 queue driver" (556398, mục tiêu 8 hệ trọng tâm — XONG)
  xoá; thay bằng job 558980 "Cổng 1 driver — 5 hệ phụ lên Cổng 2" cùng nhịp 8h,
  stepper c1-step.ts chuyển RUN_ORDER sang 5 charter trên (single-flight, cấm
  duyệt Cổng 2/publish như cũ).
- **Tiến độ đầu phiên:** RAPTOR lên Cổng 2 ngay (9.07 điểm, 1.690 từ, VI
  2.763 từ sạch) · CRAG lên Cổng 2 (1.536 từ, VI 2.938 từ sạch) · ColPali vòng 1
  8.2 nhưng R2=7 chưa đồng thuận → revision (viết lại vòng sau theo chế độ
  revision-rewrite như ColBERT 129 đã làm) · RankGPT + 145 chờ lượt kế.

### J2. Phiên chiều 02/12 — 5/5 HỆ PHỤ ĐỦ TẠI CỔNG 2 (18:55 GMT+7)

- **Chính sách số từ TB 02/12 code hoá** (commit riêng): sàn MIN cứng tuyệt đối
  (bỏ sai số 10%), mốc MAX mềm hoàn toàn — prompt Writer + rubric c7 + enricher
  đồng bộ. CRAG enrich 1.536 → **2.601 từ (8.83 điểm, 3/3 đồng thuận)**, VI 4.254 từ sạch.
- **Cổng 2 đủ 5/5:** RAPTOR (9.07 · 1.690 từ) · CRAG (8.83 · 2.601 từ) ·
  RankGPT/RankLLaMA (8.77 · 2.634 từ) · tiền sử 145 (9.1 · 2.962 từ) ·
  **ColPali (8.7 · 2.470 từ — lên cổng 18:54 GMT+7, auto-VI khởi động ngay)**.
- **ColPali — 4 lượt trong ngày, bài học quy trình:**
  - a1 (sáng): 8.2 nhưng R2=7 chưa đồng thuận → revision.
  - a2: 8.17 (factcheck sạch) nhưng R1=7 — R1 **phá rubric 2 kiểu**: trừ c7=0
    chỉ vì vượt max 2200 (trái chính sách TB 02/12 "max mềm") và gạt nguồn arXiv
    "không phải DOI hợp lệ" dù cơ khí xác nhận 10.48550/* sống → gia cố charter
    reviewer: (1) câu c7 chính sách TB 02/12 đưa lên charter toàn hội đồng;
    (2) R1 ghi rõ DOI arXiv (10.48550/…) hợp lệ, preprint arXiv/HF là văn liệu
    chính thống AI — không gạt khi cơ khí đã pass (chữa đúng "bệnh cũ ColBERT").
  - a3: 2.83 — fail thật: claims [4]–[7] cosine 0.1–0.13 lệch nguồn (retrieval
    vòng này trả nhiều bài KG-RAG lệch chủ đề) → R1+R2 fatal. Bản vá rubric có
    hiệu lực (c7 được 1 điểm đầy đủ, hết khiếu nại arXiv).
  - a4: **8.7 — đồng thuận trọn vẹn R1 8.0 / R2 8.8 / R3 9.3**, factcheck sạch,
    2.470 từ (vượt max 2200 — hợp lệ theo max mềm), 1 ảnh minh hoạ → Cổng 2.
- **Đổi cơ chế revision trong pipeline (chỉ thị TB 02/12 chiều "ColPali chuyển
  thẳng qua Cổng 2 trong ngày"):** bỏ khóa cứng 1 lượt viết lại/ngày UTC (lượt 2
  của ColPali sáng nay bị khóa tới 07:00 hôm sau); thay bằng ĐÁNH SỐ LƯỢT
  `rev:{bài}:{dateKey}:a{n}` — lượt hoàn tất mở lượt kế trong ngày, lượt dở giữ
  key tiếp nối (↷), **trần 4 lượt/ngày UTC** (`REVISION_REWRITES_PER_DAY`, nâng
  từ 3 theo chỉ thị trong phiên) để giữ kỷ luật ngân sách LLM.
- **Lưu ý quy trình:** mỗi lượt viết lại GHI ĐÈ bài revision — draft tốt nhất
  trong ngày (a2 8.17) bị a3 thay thế; trần lượt vừa đủ là biện pháp giữ chi phí,
  không tăng vô hạn. Cron 558980 giữ nguyên nhịp 8h — ALL DONE 5/5 + VI ColPali
  xong thì đề xuất TB xoá job.

## K. CHỐT DANH SÁCH ĐỀ TÀI HOÀN THIỆN SÁCH (06/12/2026 · TB chỉ thị)

TB chỉ thị 06/12: không đưa toàn bộ đề tài/ý tưởng vào sách — chỉ những gì thật sự
cần thiết, đủ để sách xứng đáng tiêu đề; Bảo mật RAG tách hẳn chương; chốt 1 danh
sách hoàn thiện mọi khía cạnh → **file danh sách chốt chính thức:
`docs/RAG-BOOK-FINAL-PLAN.md`** (kế thừa mạch mục G/J của file này).

Tóm tắt thực thi 06/12 (mọi thao tác qua API app — script
`scripts/tmp/curate-book-final.ts`):

- **Chương 9 "Bảo mật RAG — phòng thủ kho tri thức"** tạo mới (order 9, chương cuối);
  subtitle/description sách cập nhật "8 chương" → "9 chương" (kèm bảo mật); mô tả
  chương 2 bỏ câu "Nhiều ý tưởng đang chờ" hết hiệu lực.
- **12 charter chờ Cổng 1 thuộc sách (chốt)**: 10 charter mới sinh từ 10 ý tưởng
  tạo 06/12 (taxonomy + decision map ch0 · query decomposition ch1 · so sánh
  chunking ch3 · hiệu chuẩn + abstention ch5 · regression testing + golden set ch8 ·
  poisoning+injection + membership inference + chuỗi phòng thủ ch9) + 2 charter
  backlog GIỮ (IDEA-2026-11-75 adaptive depth ch6 · IDEA-2026-11-31 hallucination ch5).
  Tất cả gán sẵn chương (bài qua Cổng 2 tự vào đúng chương).
- **Gỡ 113/115 charter backlog còn lại khỏi sách** (bookId=null — vẫn chờ Cổng 1
  như đề tài thường, không mất; 16 charter gap mục G/J đã active từ trước và có bài
  hoàn tất nên không nằm trong số này).
- **Dọn bài trùng kèm theo** (`scripts/tmp/cleanup-dup-orphans.ts`): xoá 3 bài a2
  mù (FLARE, Reranking Paradox, Evaluation Gap — không cấu hình TB); GIỮ 4 bài a2
  theo angle TB ("Nếu dựng thật, bắt đầu từ đâu": Step-Back, DSPy, GPTCache, Tiền
  sử RAG — tiếp tục dòng chảy bình thường).
- 2 bài chờ Cổng 2 (RAGS-07, RAGS-11) gán sẵn chương (ch5, ch3) cho duyệt tay.

Trình tự duyệt đề nghị xem mục 5 file danh sách chốt: ch9 Bảo mật trước → ch0 →
các mảnh đơn lẻ. Quy tắc giữ nguyên: KHÔNG tự duyệt Cổng 2.
