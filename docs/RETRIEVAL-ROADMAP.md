# Retrieval Roadmap — Router–Hybrid GraphRAG + Agentic Verifier (11/2026)

> Blueprint kiến trúc truy xuất cho THE SOURCE, đánh số mục dạng **RB.n** (để phân biệt với BB gốc).
> Tiền đề: kế thừa toàn bộ hiện trạng ở `docs/GRAPHRAG-UPGRADE.md` (pgvector HNSW, Leiden 204 cộng đồng,
> modularity 0.914, 9.714 node phân lớp, chế độ local/global của Researcher).
>
> **v2 (sau review IR/MLOps 11/2026):** sửa 12 phát hiện — gộp call rerank (F1), quy ước fuse ở
> tầm source (F2), nâng cấp lexical tràn cap 4.000 (F3), re-embed toàn kho thay vì 2 thế hệ
> vector (F4), bổ sung KG path mode vào P1 (F5), giới hạn shadow TIER 0–1 + kho lưu log (F6),
> LLM-as-judge qrels (F7), nguồn câu hỏi golden từ dữ liệu thật (F8), tách hit-rate/cascade (F9),
> ngưỡng chọn sau baseline (F10), feature flag rollback (F11), budget theo productType (F12).
>
> **v3 (triển khai P0 15/11/2026):** P0 đã code xong — flag `RETRIEVAL_MODE` trong `config.ts`,
> prefix embed trong `pipeline/ingest.ts`, lexical chống tràn trong `lexical.ts`, đường v2
> (RRF + rerank gộp) trong `agents/researcher.ts`, script `scripts/reembed-v2.ts`.
> Phát hiện thêm khi triển khai (F13): **v1 không dùng láng giềng 1-hop thật** — `expandHops`
> chạy nhưng kết quả chỉ để nạp node rows, danh sách nguồn cuối vẫn chỉ từ vector top-k
> (láng giềng hop không bao giờ vào seen). Sửa đúng chỗ = KG path mode P1 (RB 5.2).
> Nguồn dữ liệu mới: **Kaggle PAT** (env `KAGGLE_PAT`) — đã xác minh hoạt động; xem RB 12.
>
> **v4 (triển khai P1 + golden set 15/11/2026):** P1 code xong và bật trong v2:
> `src/lib/retrieval.ts` (TIER 0 router mềm theo type câu hỏi + TIER 1 RRF mọi danh sách +
> KG path mode RB 5.2 + láng giềng 1-hop thật — sửa F13 + shadow v1 thuần); CRAG-lite
> (RB 5.1: grader gộp → rewrite → re-retrieve, ≤ 2 vòng, cap 8 call/project) trong
> `agents/researcher.ts`; bảng `RetrievalEval` (RB 8.4, retention 30 ngày dọn ở
> CONSOLIDATE) + shadow mode tự chạy khi v2 bật (jobId truyền từ phases.ts); golden set
> 80 câu + qrels LLM-as-judge (rubric `rubric-3muc-v1` đóng băng) + baseline chạy qua
> `scripts/golden-set-{build,qrels,eval}.ts` — số liệu ở `docs/golden/baseline-*.md`.
> **F15 (phát hiện khi chạy judge):** SDK z-ai in 429 như lỗi chết nhưng không phá
> tiến trình khi có handler `unhandledRejection`; GLM hạn mức theo cửa sổ dài (~giờ)
> — judge phải pacing 2s/câu + retry 45s (đã vá trong script qrels).
>
> **v5 (triển khai P2 15/11/2026 — hoàn tất toàn lộ trình triển khai):**
> `src/lib/digest.ts` (RB 6 — digest 2 tầng mini-RAPTOR: tier 2 mỗi domain top ≤ 20
> cộng đồng → 1 tóm tắt dự báo + tier 3 toàn cục; ≤ 5 LLM call/đêm KHÔNG tính budget
> project, đếm vào JobStep `consolidate:domain_digest`); model `DomainDigest` mới;
> router `dự báo` (RB 3) giờ truy vấn digest domain TRƯỚC rồi mới community (RB 6);
> lexical chuyển sang **Postgres FTS** (RB 4.1b/9.7 — cột `fts` tsvector GENERATED
> + GIN trong `Source`, fast-path `lexicalFts` dùng ts_rank, fallback quét JS khi
> đa câu hỏi/chưa dựng cột). **F16 (phát hiện P2):** cột id của DB gốc schema_v1
> là TEXT không phải UUID — subquery domain lọc trong FTS phải so `text = text`
> (cast `::uuid` gây 42883). Cũng trong ngày: **TB yêu cầu tạm gỡ toàn bộ cron**
> (7 job — bản lưu định nghĩa ở `docs/CRON-JOBS-BACKUP.md`; lý do liên quan quota
> `cron_trigger` của plan free bắt đầu chặn lượt chạy) — mọi pha giờ chạy TAY.

## 1. Hiện trạng: THE SOURCE đã là Hybrid GraphRAG

| Lớp | Hiện có trong code | Tương đương |
|---|---|---|
| Dense vector | `vectorTopK` — pgvector ANN, fallback cosine TS | Naive/Advanced RAG |
| KG cục bộ | `vectorTopK(k=6) → expandHops(1)` — BB 22.1 | LightRAG local |
| Toàn cục | `globalTopCommunities → communityPaperNodes` | GraphRAG global |
| Lexical | `lexicalRetrieveSources` (enricher) | BM25 hybrid |
| Router | Fallback kết quả: local < 3 nguồn → global | Router 1 tầng |

Bốn ràng buộc chi phối mọi quyết định (xem lại khi muốn thêm lớp mới):

1. **Budget LLM mỗi project** (`llmBudget` mặc định 40) — loại mọi kiến trúc gọi LLM ở index-time.
2. **Pipeline batch (cron)** — độ trễ chấp nhận được, ưu tiên chi phí.
3. **Corpus mức abstract** (~223 nguồn/ngày, chưa fulltext).
4. **Loại câu hỏi biết trước** trong charter: `mô tả | nhân quả | dự báo`.

## 2. Đánh giá 8 hệ RAG theo ràng buộc THE SOURCE

| Hệ | Điểm | Kết luận |
|---|---|---|
| LightRAG local + GraphRAG global | 9/10 | Giữ làm lõi (đã xây 70%) |
| Advanced RAG (rerank, query rewrite) | 8/10 | Thiếu — P0 |
| Agentic / CRAG-lite | 8/10 | P1 |
| Contextual Retrieval (Anthropic) | 7/10 | P0 (node text ngắn) |
| RAPTOR | 6/10 | Chỉ làm bản 2 tầng — P2 |
| Microsoft GraphRAG index đầy đủ | 3/10 | LLM-extract/1 doc ≫ budget — KHÔNG xây |
| LazyGraphRAG | 3/10 | Giá trị = hoãn chi phí index; ta đã hoãn sẵn — KHÔNG xây |
| ColPali (multimodal) | 2/10 | Chưa có fulltext — spike ở P3 |

## 3. Kiến trúc đích

```
Câu hỏi nghiên cứu (charter, có type)
        │
   [TIER 0 · Router mềm theo loại câu hỏi]
   mô tả ──────► local mode      (LightRAG: vector + 1-hop)
   nhân quả ───► KG path mode    (cạnh cites/uses_method, 2-hop có hướng — xây ở P1, RB 5.2)
   dự báo ─────► global mode     (community → domain digest)
   ── mọi mode đều fallback xuống mode kế tiếp nếu < 3 nguồn trust ≥ 0.5 (cascade)
      (mode KHÔNG tồn tại thì bỏ qua — không chặn cascade)
        │
   [TIER 1 · Ensemble + Fuse]
   dense + lexical ──► RRF fusion ──► RERANKER ──► filter trust ≥ 0.5, loại retracted
        │
   [TIER 2 · Global hierarchy — mini-RAPTOR]
   cộng đồng Leiden ──► tóm tắt tầng domain ──► tóm tắt tầng global (RB 6)
        │
   [TIER 3 · CRAG-lite loop]
   grader chấm bộ nguồn (1 call) ─► đủ → trả về
                                   └► thiếu → viết lại query → retry tối đa 2 vòng
                                      — chỉ khi budget researcher còn (RB 7)
```

Nguyên tắc: **router mềm dạng cascade** (mỗi mode thử rồi mới rơi xuống mode kế tiếp), không route
cứng một lần — câu hỏi "nhân quả" vẫn được hưởng local nếu KG path không trả đủ nguồn.

## 4. P0 — Reranker + RRF + Contextual prefix (1–2 ngày, chỉ 1 call LLM/project)

### 4.1 RRF fusion (Reciprocal Rank Fusion)

Hiện tại `researcher` ghép kết quả theo thứ tự gặp (Map `seen`, giữ score đầu tiên). Thay bằng RRF:

```
score(d) = Σ_over_lists  1 / (60 + rank_i(d))
```

- **Quy ước quan trọng (fuse ở tầm SOURCE):** `vectorTopK` trả về GraphNode, `lexicalRetrieveSources`
  trả về Source — hai loại thực thể khác nhau. Ánh xạ node → `props.sourceId` TRƯỚC khi fuse;
  node stub không có sourceId bị loại ở bước này. Thực thể của danh sách RRF là Source.
- Đầu vào: `vectorTopK` (node) và `lexicalRetrieveSources` (mở rộng dùng cho researcher,
  hiện chỉ enricher dùng) — **lexical lấy k=20** để RRF có ý nghĩa (danh sách dài hơn
  danh sách dense k=6 mới tạo được hợp nhất có ích).
- Tham số k=60 theo chuẩn; không cần tinh chỉnh ở quy mô này.
- Sau RRF mới đến reranker và filter trust.
- **Điều kiện tiên quyết lexical:** hàm hiện quét `take: 4000` nguồn trong JS — kho 1.086 nguồn
  (+~223/ngày) sẽ tràn cap sau ~18 ngày, chặn đúng nguồn MỚI NHẤT (quan trọng nhất với báo chí).
  P0 phải kèm một trong: (a) lọc theo domain + năm trước khi quét và nâng cap, hoặc (b) chuyển
  sang Postgres FTS (tsvector + GIN index). Chọn (a) cho nhanh, đặt lịch chuyển (b) ở P2.

### 4.2 Reranker

Rerank top ~20 nguồn sau RRF trước khi cắt về số lượng gửi Writer. Ưu tiên theo thứ tự:

| Phương án | Chi phí | Ghi chú |
|---|---|---|
| A. LLM listwise gộp (1 call/project) | **1 call/project** — xếp hạng TOÀN BỘ câu hỏi × ứng viên trong 1 prompt | Tính vào `llmUsed` — dùng phương án này trước |
| B. NIM rerank API (cross-encoder) | Theo giá NIM | Chuyển sang khi khối lượng tăng |

Quyết định: **A trước** — khớp cơ chế theo dõi budget sẵn có, không thêm hạ tầng.
Chống thiên lệch vị trí: **xáo trộn thứ tự ứng viên** trước khi gửi, yêu cầu JSON ra theo id.

**RG-4 (05/12 — TB duyệt): B đã wiring xong qua flag `RERANK_PROVIDER=llm|nim|off`**
(đường `nim` giải phóng 1 call researcher — không tính llmUsed; mỗi câu hỏi 1 call
NIM chạy song song, điểm ứng viên = max qua các câu; lỗi/endpoint chết → thoái hoá êm về A).
SỬA MODEL 06/12 (TB chỉ ra NVIDIA đã đổi thế hệ — probe 05/12 dùng tên cũ
`nv-rerankqa-mistral-4b-v3-ranker` nên gateway trả 404 và TƯỞNG SAI rằng account
chưa được cấp hàm): cả họ rerank cũ NVIDIA đã EOL (nv-rerankqa-mistral-4b-v3
404-account · llama-nemotron-rerank-1b-v2 410 Gone 2026-08-25 · vl-1b-v2 410 Gone
2026-11-16). Model hosted HIỆN TẠI: **`nvidia/nemotron-3.5-rerank-8b`** (docs
`nvidia-nemotron-3_5-rerank-8b` · model card phát hành 2026-10-20 · đánh giá 34
ngôn ngữ CÓ tiếng Việt) — schema RankRequest mới `{model, query:{text},
passages:[{text}], truncate:"END"}` → response `{rankings:[{index,logit}]}`.
Verify live 06/12 bằng NIM_API_KEY của dự án: 200 OK, query VI xếp đúng passage
EN (cross-lingual ổn — rủi ro chính của kế hoạch đã đo được là không có).

A/B golden 06/12 (`scripts/golden-rerank-ab.ts` — 50 câu VI có qrels, pool top-20
sau RRF, chỉ đổi thứ tự; report `docs/golden/rerank-ab-2026-12-05.md`):
A = thứ tự RRF (hiện trạng) · B = NIM 8b · C = NIM 1b (biến thể nhẹ ~0.3s/call,
không có docs chính thức):

| Chỉ số | A (RRF) | B (NIM 8b) | C (NIM 1b) |
|---|---|---|---|
| relevance@6 | 51.0% | **51.0% (0.0pp)** | 49.7% (−1.3pp) |
| NDCG@6 | 0.738 | **0.764 (+0.026)** | 0.755 |
| có grade-2 trong top-6 | 88.0% | 86.0% (−2pp, 1 câu) | 86.0% |
| cặp ↑/↓ | — | 13↑ / 9↓ | 12↑ / 9↓ |
| latency/call | — | med 3.1s · p90 10.8s | med 0.3s |

→ **Chốt 06/12: BẬT `RERANK_PROVIDER=nim` (model mặc định 8b trong config, không
cần NIM_RERANK_MODEL)**: rel@6 không giảm (an toàn cho Writer), NDCG tăng (grade-2
nguồn đẩy lên cao hơn — thứ tự tốt hơn cho outline/draft), giải phóng 1 call GLM
(RB 7) cho grader/rewrite, chi phí ~3–5s/project (call song song). Biến thể 1b
kém cả hai chỉ số → không dùng. Ghi chú 422 content-safety NIM từ chối oan 5/50
câu (đều domain life/y-sinh — abstract nguồn chứa thuật ngữ y khoa, đúng F14):
per-question allSettled tự chịu — câu đó mất đóng góp điểm, các câu khác vẫn
chạy; cả 3 câu charter đều bị chặn thì thoái hoá về LLM listwise (đường sống).

### 4.3 Contextual prefix trước embed + re-embed toàn kho MỘT LẦN

Node text hiện rất ngắn (label + abstract cắt). Chèn tiền tố ngữ cảnh trước khi embed:

```
[domain · venue · năm] label — abstract
```

**Quyết định: re-embed toàn kho một lần**, KHÔNG giữ node cũ nguyên vector. Lý do: hai "thế hệ
vector" trong cùng index HNSW gây lệch ranking hệ thống (phân phối embedding dịch theo text);
chi phí re-embed ~10.000 node × ~1k token ≈ 10M token embed — thấp hơn LLM sinh văn bản 2–3
bậc độ lớn, chấp nhận được. Quy trình: theo đúng `docs/GRAPHRAG-UPGRADE.md` mục 3 (đổi env →
chạy `scripts/pgvector-upgrade.ts` backfill → xoá `embed` cũ để pipeline embed lại theo định dạng mới).

### 4.4 Việc nhận (acceptance)

- Golden set (RB 8) chạy trước/sau trên cùng snapshot: hit-rate mode đầu tiên tăng, relevance@k không giảm.
- Rerank tiêu thụ đúng **1 call/project** (gộp toàn bộ câu hỏi — RB 4.2 phương án A).
- Toàn bộ P0 bật/tắt được bằng `RETRIEVAL_MODE=v1|v2` (RB 9.6) — rollback không cần git.

## 5. P1 — CRAG-lite loop + KG path mode trong Researcher

### 5.1 CRAG-lite loop

Mở rộng `retrieveForProject`: sau khi gộp nguồn theo cascade hiện tại:

1. Grader (1 LLM call, gộp chấm TOÀN BỘ câu hỏi): ĐỦ / THIẾU + thiếu gì theo từng câu.
2. Nếu THIẾU: viết lại query (bổ sung khía cạnh thiếu) → chạy lại 1 vòng retrieve; lặp
   tối đa 2 vòng rồi dứt điểm (dù vẫn thiếu thì ghi nhận vào JobStep).
3. Cap cứng theo budget: researcher được cấp **tối đa 8 call/project** cho cả grader + rewrite
   (BB: budget 40 chia cho scout/researcher/writer/reviewers/factcheck — RB 7).

Yêu cầu phi chức năng: mọi vòng lặp ghi vào `JobStep` để phân tích sau (số vòng, lý do THIẾU).

### 5.2 KG path mode (câu hỏi nhân quả)

Tier 0 đã hứa mode này — đây là hạng mục xây thật ở P1:

1. Seed: `vectorTopK(q, 4, { kind: "paper" })` — lấy paper xuất phát.
2. Duyệt cạnh **có hướng** từ node paper: `cites` (ra), `uses_method` (ra) — độ sâu 2 hop,
   giới hạn bậc mỗi node ≤ 10 để chống nổ đồ thị.
3. Thu gom node paper chạm được → ánh xạ sourceId → filter trust ≥ 0.5 như các mode khác.
4. Nếu < 3 nguồn: cascade xuống local mode (RB 3).

Không cần LLM call — thuần duyệt đồ thị. Truy vấn Prisma trên `GraphEdge` theo index `dstId`
và PK `(srcId, dstId, rel)` sẵn có.

## 6. P2 — Digest 2 tầng (mini-RAPTOR trên cộng đồng)

Trong pha CONSOLIDATE (23:00), sau bước `consolidate:communities`:

- **Tầng 1 (đã có):** tóm tắt từng cộng đồng Leiden.
- **Tầng 2 (mới):** mỗi domain gom top cộng đồng → 1 tóm tắt domain (4 call/đêm).
- Tầng 3 tuỳ chọn: 1 tóm tắt global cho namespace `global`.

Giới hạn đầu vào: mỗi digest nhận tối đa 20 cộng đồng × topLabels + 200 ký tự tóm tắt/cộng đồng —
chống vỡ token khi kho lớn. Mode `dự báo` của router truy vấn digest domain trước, community sau.

## 7. Phân bổ budget chuẩn (bảng tham chiếu khi khởi tạo project)

Mặc định cho **productType=deep**. Với `quick`: giảm Writer xuống 6, Reviewers xuống 8
(tổng ~32) — không dùng đủ là bình thường, cap chỉ là trần:

| Pha | Cap call/project (deep) | Ghi chú |
|---|---|---|
| Scout | 6 | chọn đề tài, đề xuất charter |
| Researcher (rerank 1 + grader/rewrite ≤7) | 8 | gồm rerank gộp (RB 4.2) + CRAG-lite (RB 5.1) |
| Writer | 12 | viết bài |
| Reviewers + factcheck | 12 | 3 cổng duyệt |
| Dự phòng | 2 | enrich/translate |

Digest đêm (RB 6) không tính vào budget project — chạy ở pha hệ thống CONSOLIDATE, nhưng
**vẫn ghi đếm call riêng vào JobStep** để không phình lặng lẽ (mục tiêu ≤ 5 call/đêm).

## 8. Khối đánh giá (golden set) — chất liệu cho series

### 8.1 Soạn câu hỏi

- **20 câu hỏi/domain** (80 câu), cố định câu chữ, gắn nhãn type `mô tả|nhân quả|dự báo`.
- **Nguồn moi câu hỏi từ dữ liệu thật** (chống thiên lệch soạn tay): (a) researchQuestions của
  các project đã chạy, (b) log lần fallback `seen.size < 3`, (c) lần factcheck bác claim vì
  nguồn yếu. Chỉ viết tay để bù phần thiếu hụt — ghi nguồn gốc từng câu vào metadata.

### 8.2 Ground truth (qrels) — bắt buộc trước khi so sánh

- **LLM-as-judge** chấm từng cặp (câu hỏi, nguồn) theo rubric cố định 3 mức: liên-quan-chặt /
  liên-quan-một-phần / không-liên-quan. Judge prompt đóng băng, chỉ số model ghi vào metadata.
- TB spot-check 10% (8 câu) để hiệu chuẩn judge — sai lệch > 20% thì chỉnh rubric trước khi tin.
- Từ qrels tính **relevance@6** (tỷ lệ nguồn ≥ mức liên-quan-một-phần) — chỉ số CHÍNH, đo độc lập Writer.

### 8.3 Chỉ số đo

1. **Relevance@6** — từ qrels (8.2). Chỉ số chính.
2. **Hit-rate mode đầu tiên** — tỷ lệ câu hỏi đạt ≥ 3 nguồn trust ≥ 0.5 ngay ở mode đầu tiên theo
   type; **tỷ lệ cascade** báo cáo riêng làm chỉ số chẩn đoán (cascade là thiết kế, không phải lỗi).
3. **Chi phí LLM/câu hỏi** — từ `llmUsed`.
4. **Precision-qua-Writer (proxy phụ)** — tỷ lệ nguồn retrieve được Writer/factcheck thực dùng;
   chỉ so sánh trong cùng cấu hình Writer.

Đo trên **một snapshot kho cố định** (export khi tạo golden set) — chống nhiễu do kho tăng ~223 nguồn/ngày.

### 8.4 Shadow mode — CHỈ áp cho TIER 0–1

- Job thật vẫn chạy pipeline cũ; pipeline mới chạy song song **chỉ ở tầng retrieval thuần**
  (router + RRF + lexical — không LLM call) rồi ghi kết quả.
- TIER 3 (CRAG-lite) có LLM call → KHÔNG chạy shadow, chỉ đánh giá trên golden set offline theo đợt.
- **Kho lưu log:** bảng `RetrievalEval` (jobId, question, mode, rankedSourceIds, scores, createdAt)
  — retention 30 ngày; hoặc tạm ghi vào `JobStep.note` JSON nếu chưa muốn thêm bảng.
- Mọi ngưỡng chấp nhận (RB 10) được chốt SAU khi có baseline P0 chạy trên golden set.

## 9. Rủi ro & cách xử lý

| Rủi ro | Cách xử lý |
|---|---|
| 9.1 Reranker listwise thiên lệch vị trí (vị trí đầu ưu tiên) | Xáo trộn thứ tự trước khi gửi, khử thiên lệch theo prompt |
| 9.2 Hai thế hệ vector lệch ranking hệ thống | **Đã tránh ở thiết kế**: re-embed toàn kho một lần (RB 4.3) — không để chế độ hỗn hợp |
| 9.3 Corpus tăng làm kết quả A/B giữa các ngày không so được | Golden set chạy trên snapshot cố định (RB 8.3) |
| 9.4 Digest đêm vỡ token khi kho lớn | Cap đầu vào 20 cộng đồng × 200 ký tự (RB 6) |
| 9.5 Cascade khiến 1 câu hỏi quét nhiều mode → chậm | Batch là pipeline cron — chấp nhận; vẫn theo dõi thời lượng JobStep |
| 9.6 P0 làm hỏng chất lượng bài đêm | Feature flag `RETRIEVAL_MODE=v1\|v2` (env) — vẽ lại về v1 không cần rollback code; đổi flag xong job đêm sau tự dùng chế độ cũ (idempotent) |
| 9.7 Lexical tràn cap 4.000 nguồn khi kho lớn | Lọc domain + năm trước khi quét (P0), chuyển Postgres FTS tsvector (P2) — RB 4.1 |
| 9.8 Judge chấm qrels lệch so con người | Spot-check TB 10%; sai lệch > 20% thì đóng băng rubric mới trước khi dùng số (RB 8.2) |
| 9.9 NIM content filter từ chối oan (F14, phát hiện 15/11) | 5 node bị 422 "content safety" (vd cụm "Text as Data") → đã xoá embed, cờ `embedV2=2`; node vẫn tìm được qua lexical + RRF + đồ thị. Nếu số lượng tăng: cân nhắc embed fallback bằng title biến hình (thay dấu cách) |

## 10. Lộ trình & tiêu chí hoàn thành

| Giai đoạn | Việc | Tiêu chí hoàn thành |
|---|---|---|
| **P0 (đã triển khai + bật 15/11)** | RRF + rerank gộp + re-embed prefix + lexical chống tràn | Code + re-embed + pgvector + bật v2 + E2E xác minh xong; baseline golden 50/80 câu đã chạy (bảng dưới) — còn bù 30 câu khi hạn mức GLM nguội |
| **P1 (đã code + bật 15/11, xem baseline)** | CRAG-lite + KG path mode (RB 5.2) + **đã sửa F13: láng giềng hop thật** | Code xong trong `retrieval.ts` + `researcher.ts`; đo đầy đủ sau khi qrels đủ 80 câu + shadow tích luỹ ≥ 1 tuần; ngưỡng chốt SAU số liệu đó (RB 10) |
| **P2 (đã code + bật 15/11 — v5)** | Digest 2 tầng + router dự báo + chuyển lexical sang Postgres FTS | Code xong (`digest.ts` + router dự báo + `lexicalFts` + cột fts/GIN); router dự báo đã kiểm chứng với digest tổng hợp (hit mode đầu ngay); digest LLM thật chờ hạn mức GLM nguội — chạy `bun scripts/domain-digest-run.ts` hoặc pha CONSOLIDATE (giờ chạy tay); tiêu chí "≤ 5 call/đêm ổn định 7 ngày" đếm từ khi cron bật lại |
| **RG-1+RG-2 (đã triển khai + bật 24/11 — xem 10.4/10.5)** | RG-1 PPR trong kgpath + gate từng node; RG-2 HyDE có điều kiện trong CRAG-lite (từ 2 bài RAGS-01/02) | RG-1: 0 LLM, PPR ≡ BFS trên kho sao-hình-stub ở CẢ HAI nền (local-hash lẫn NIM sau khôi phục key — không giảm, đạt); RG-2: A/B +7.7pp trên nền local-hash yếu → **−1.2pp trên nền NIM thật** (10.5 — lợi ích hôm trước phần lớn là của nền embed yếu) — chờ số shadow pipeline thật rồi TB chốt, flag `RETRIEVAL_HYDE` rollback 1 biến |
| P3 | Spike ColPali fulltext eupmc | Báo cáo đánh giá: chi phí lưu trữ/benchmark — quyết định mới sau spike |

P3 chỉ là **spike nghiên cứu** (thử nghiệm thời hạn), không cam kết triển khai.
**Mọi ngưỡng số ở P1/P2 chốt sau khi có baseline từ P0 chạy trên golden set (RB 8.4).**

### 10.1 Nhật ký vận hành P0

1. Đặt `RETRIEVAL_MODE=v2` trong `.env`/`.env.local` khi muốn bật (mặc định `v1` — rollback = xoá biến).
2. Chạy `bun scripts/reembed-v2.ts` — idempotent theo cờ `props.embedV2`, lỗi mạng tự bù lượt sau.
3. Node mới từ ngày triển khai tự dùng định dạng prefix mới trong ingest (`embedText(w, q.domain)`).

**Nhật ký 15/11/2026 (đã chạy):**
- Re-embed toàn kho: 1103/1112 node thành công (NIM 2048-dim); 9 node bị NIM content filter
  422 từ chối oan — 5 node lệch chiều cũ đã xoá embed + cờ `embedV2=2`, 4 node giữ embed NIM cũ (đúng 2048, định dạng cũ).
- pgvector dựng lại (`vec` halfvec(2048) + HNSW, backfill 1119 vector) — cột vec đã từng mất sau reset sandbox, nhớ chạy lại sau mỗi lần `bun run db:push`.
- `RETRIEVAL_MODE=v2` đã bật.
- E2E project `E2E-V2-2026-11`: bài "When Algorithms Judge…" 2341 từ, 7 nguồn trích đều đúng đề tài
  (trust 0.9–1.0), llmUsed 6/40 (rerank đúng 1 call — đạt RB 4.4). Bài đã bị TB yêu cầu xoá
  cùng lô bài trùng sáng 15/11 (dọn Cổng 2) — đề tài E2E chuyển `archived`.

### 10.2 Nhật ký triển khai P1 + baseline golden set (15/11/2026)

**Đã triển khai (bật ngay trong v2, rollback vẫn là `RETRIEVAL_MODE=v1`):**
- `src/lib/retrieval.ts` — tầng TIER 0–1 thuần dùng chung cho pipeline + shadow + eval:
  router mềm theo type (mô tả→local, nhân quả→kgpath, dự báo→global community), RRF fuse
  MỌI danh sách (kgpath/global/dense/láng giềng/lexical), lọc trust batch, cache vector
  câu hỏi. KG path mode duyệt cạnh `cites`/`uses_method` CÓ HƯỚNG 2-hop, bậc ≤ 10 (RB 5.2).
  Láng giềng 1-hop giờ là DANH SÁCH RRF thật — sửa F13 (trước đây kết quả hop bị bỏ).
- `agents/researcher.ts` — CRAG-lite (RB 5.1): grader gộp 1 call → thiếu thì rewrite 1 call
  (tiếng Anh) → re-retrieve thuần, tối đa 2 vòng; cap researcher 8 call/project (rerank 1 +
  grader/rewrite ≤ 7); rerank chuyển xuống SAU CRAG để pool cuối cùng được xếp hạng 1 lần;
  mọi vòng ghi AgentRun (`collect_v2_diag`) — thoả yêu cầu ghi phân tích sau của RB 5.1.
- Shadow mode (RB 8.4): `collectSourcesV2({jobId})` chạy song song v1 thuần + ghi 2 dòng
  RetrievalEval (kind=shadow)/câu hỏi; retention 30 ngày dọn ở bước CONSOLIDATE mới
  `consolidate:eval_retention`.
- Golden set (RB 8.1–8.2): 80 câu (20/domain; 15 câu từ charter thật + 65 suy dẫn từ nguồn
  thật; loại: 49 mô tả / 29 nhân quả / 2 dự báo) — `docs/golden/golden-set.json` CỐ ĐỊNH.
  Qrels LLM-as-judge rubric `rubric-3muc-v1` (đóng băng), spot-check 10% ở
  `docs/golden/spot-check.md` — **TB cần đối chiếu trước khi chốt ngưỡng** (RB 8.2).

**Baseline tạm (50/80 câu — formal 20 + life 20 + social 10; còn thiếu applied 20 do
GLM 429 hạn mức theo giờ, bù khi nguội: chạy lại `golden-set-qrels.ts` rồi `golden-set-eval.ts`):**

| Chỉ số | v1 (cũ) | v2 (P0+P1) | Đọc |
|---|---|---|---|
| relevance@6 (CHÍNH) | 69.3% | 67.7% | chênh −1.6pp < sai số mẫu 50 câu (~±7pp) — xem như KHÔNG GIẢM (RB 4.4) |
| hit-rate mode đầu | 100% | 98.0% (cascade 2%) | cả hai gần bão hoà trên kho hiện tại |
| có nguồn grade-2 trong top-6 | 86.0% | 88.0% | v2 nhỉnh hơn ở tầng chất lượng cao |
| số nguồn trả về cho tầng sau | 6.0 | 19.2 | v2 nuôi rerank + writer bằng pool lớn hơn 3× — giá trị thật nằm ở tầng này |
| chi phí LLM/câu (TIER 0–1) | 0 | 0 | đúng thiết kế shadow (RB 8.4) |

Ghi chú đọc baseline: (1) rel@6 đo TRƯỚC rerank — rerank/CRAG của v2 chưa tính vào
(theo dõi qua shadow mode trong pipeline thật); (2) câu `dự báo` chỉ có 2 câu — quá ít,
chờ P2 digest; (3) láng giềng 1-hop hiện trả 0 nguồn vì references phần lớn là node stub
chưa có nguồn thật — cơ sở hạ tầng sẵn, giá trị tăng theo độ phủ kho; (4) **chưa chốt
ngưỡng P1/P2** — chờ qrels đủ 80 câu + shadow ≥ 1 tuần (RB 10).

### 10.3 Nhật ký triển khai P2 (15/11/2026)

**Đã triển khai + kiểm chứng (bật ngay, rollback vẫn là `RETRIEVAL_MODE=v1`):**
- Model `DomainDigest` (tier 2 domain / tier 3 global, unique [domain, tier]) +
  `src/lib/digest.ts`: mỗi domain top ≤ 20 cộng đồng theo memberCount × (topLabels +
  200 ký tự summary/cộng đồng — RB 9.4) → 1 LLM call tóm tắt ĐỊNH HƯỚNG DỰ BÁO tiếng
  Việt → embed NIM → upsert; tier 3 gom 4 digest domain → 1 call toàn cục
  (topCommunities = top 5/domain). Lỗi từng domain bị cô lập — không chết chuỗi
  (đã kiểm chứng khi GLM 429 toàn bộ: 4 domain fail độc lập, tier 3 từ chối đúng).
- Bước CONSOLIDATE mới `consolidate:domain_digest` (sau communities) — đếm LLM call
  vào JobStep output, KHÔNG tính budget project (RB 6). Chạy tay giữa ngày:
  `bun scripts/domain-digest-run.ts` (không ghi JobStep — không phá idempotent pha đêm).
- Router `dự báo` (retrieval.ts): nguồn từ digest domain TRƯỚC (tier 2, hoặc tier 3
  khi câu hỏi không gắn domain) rồi mới cộng đồng khớp query — đúng RB 6. Kiểm chứng
  với digest tổng hợp (topCommunities thật): câu dự báo hit ngay mode đầu (global),
  10–16 nguồn; đã dọn digest tổng hợp sau kiểm chứng.
- Lexical → **Postgres FTS** (RB 4.1b/9.7): cột `fts` tsvector GENERATED ALWAYS
  (title+abstract, english) STORED + GIN trong `Source` (mở rộng
  `scripts/pgvector-upgrade.ts` phần B — chạy lại sau MỌI `db:push`, GENERATED tự
  backfill). Fast-path `lexicalFts`: to_tsquery OR (giữ ngữ nghĩa BM25-lite cũ —
  mỗi term khớp cộng điểm, câu Việt vẫn khớp thuật ngữ Anh lẫn trong câu), ts_rank
  sắp xếp, lọc trust + retracted + domain (subquery GraphNode) ngay trong SQL —
  hết quét JS O(N) và hết nỗi tràn scanCap (RB 9.7). Fallback JS khi đa câu hỏi
  (enricher) hoặc chưa dựng cột.
- **F16:** DB gốc schema_v1 dùng cột id TEXT (không phải uuid) — subquery domain
  trong FTS phải so sánh `text = text`; cast `::uuid` gây 42883 `operator does not
  exist: text = uuid`. Đã bỏ cast.
- **Cron tạm gỡ theo chỉ thị TB** (7 job, bản lưu `docs/CRON-JOBS-BACKUP.md`; quota
  `cron_trigger` plan free đã bắt đầu chặn lượt chạy INGEST). Toàn bộ pha chạy tay
  qua nút Bảng điều khiển hoặc `POST /api/pipeline {"phase":...}`. Việc chờ GLM
  nguội: digest thật (`domain-digest-run.ts`), bù qrels 30 câu
  (`golden-set-qrels.ts` → `golden-set-eval.ts`), rồi bật lại cron khi TB yêu cầu.

**Còn nợ GLM 429 (hạn mức theo cửa sổ dài):** digest LLM thật (chưa có dữ liệu —
router dự báo dùng fallback community cho tới khi có), qrels 30 câu applied.
Cả hai tự hoàn tất khi hạn mức nguội — chạy tay hoặc bật lại cron.

### 10.4 Nhật ký triển khai RG-1 + RG-2 (24/11/2026 — từ 2 bài RAGS-01/02)

**Sự cố nền phát hiện khi đo lại (đã vá):** kho đang lẫn HAI THẾ HỆ vector trong cùng index —
node cũ embed bằng NIM (khoảng 15/11, còn key) + node mới local-hash (NIM_API_KEY mất khỏi env
sau reset sandbox ~23/11, `.env` mtime 23/11 10:24 không còn khoá) → query local-hash so với
corpus NIM lệch miền tuyệt đối (cosine ~0.02) → tầng dense âm thầm suy sụp (golden v1 tụt
69.3% → 1.3% khi đo thử). Vá theo đúng swap-provider: bỏ cờ `props.embedV2` toàn bộ rồi chạy
`scripts/reembed-v2.ts` → **1.781/1.781 node re-embed một thế hệ (local-hash 2048) + vec đồng bộ**;
cộng đồng Leiden vốn đã đồng nhất (cosine 1.000). Lưu ý: local-hash yếu hơn NIM (bag-of-words)
— mọi số từ 24/11 là sàn trên nền embed local-hash; nếu NIM key trở lại thì đổi model =
re-embed toàn kho một lần nữa (quy tắc GRAPHRAG-UPGRADE mục 3, đúng bài học F4).

**RG-1 — Personalized PageRank trong `kgPathList` (RAGS-01):**
- Thân BFS tách thành `kgPathListBfs` (rollback); mặc định `kgPathListPpr`: seed vectorTopK
  trọng số 0.85^rank → nạp subgraph 2-hop bằng đúng truy vấn Prisma cũ (gom TOÀN BỘ cạnh,
  không chỉ cây duyệt) → power iteration `p = 0.15·s + 0.85·Mᵀp` trên cạnh cites CÓ HƯỚNG
  (hub được nhiều paper trong vùng trích → điểm dồn), 20 vòng / early-stop Δ<1e-6 → top 24 node
  → **relevance gate từng node lan toả** (cosine ≥ 0.3 với câu hỏi — chống memory-induced
  degradation tại nguồn; seed không gate vì đã qua xếp hạng dense) → ánh xạ sourceId.
- Flag `RETRIEVAL_KG=ppr|bfs` (file-first như RETRIEVAL_MODE — RB 9.6); diag `kg` trong
  `collect_v2_diag` lessons.
- Đo BEFORE/AFTER trên golden (cùng snapshot coherence): nhân quả 34.1% → 34.1%, tổng thể
  31.0% → 31.0% — **trùng tuyệt đối**. Nguyên nhân cấu trúc: đồ thị hiện là sao-hình — 91%
  node là stub (chưa có nguồn thật, ~18k) và stub KHÔNG có cạnh ra (references chưa ingest) →
  mở 2-hop thực chất dừng ở 1-hop, tập node-đúng-nguồn chạm được ≈ 4 seed → PPR và BFS quy
  về cùng danh sách. Tiêu chí hồ sơ (rel@6 nhân quả KHÔNG GIẢM) đạt; cơ chế đúng và 0 chi phí —
  phát huy dần khi độ phủ nguồn thật tăng (ingest + upsert refId nối stub → node thật).

**RG-2 + RG-2b — HyDE có điều kiện trong CRAG-lite (RAGS-02):**
- `hydeAbstracts()` (researcher.ts): 1 CALL GỘP cho mọi câu thiếu loại MÔ TẢ (RG-2b — nhân quả
  đã có đồ thị, dự báo điểm gãy temporal) — sinh ~120 từ EN abstract giả định (bối cảnh →
  phương pháp → kết quả → hệ quả). Chỉ gọi khi grader THIẾU + còn quỹ; lỗi thì bỏ danh sách
  hyde lượt đó, không chặn CRAG. Số call giữ nguyên trần: grader 1 + rewrite 1 + hyde 1 =
  3/vòng × ≤ 2 vòng + rerank 1 = 7 ≤ 8 (RB 7).
- `retrieveForQuestions()` nhận `hydeText` theo câu → embed **input_type="passage"** (chi tiết
  quyết định — tài liệu giả định cùng miền phân phối với corpus) → `vectorTopK` bằng chính
  vector đó → **danh sách hyde RRF THỨ 6** (cộng tín hiệu, không thay dense/lex/kgpath);
  `PerQuestionResult.lists.hyde` ghi vết; flag `RETRIEVAL_HYDE` (mặc định bật, `=0` tắt);
  lessons `hyde: {used, rounds}` trong `collect_v2_diag`.
- **Đo A/B offline nhóm mô tả (28 câu có qrels, cùng snapshot):** rel@6 **29.8% → 37.5%
  (+7.7pp)** — vượt xa tiêu chí hồ sơ (≥ +2pp); grade-2 trong top-6 78.6% → 82.1%; 10 câu
  cải thiện / 2 tụt. Sinh tài liệu qua GLM TRỰC TIẾP (không qua chargeLlm — call đo offline
  không đếm budget charter), cache `docs/golden/hyde-docs.json` (idempotent), báo cáo
  `docs/golden/hyde-ab-2026-11-24.md`. Metric "call/project tăng ≤ +1,5" theo dõi qua
  shadow khi pipeline chạy lại (hồ sơ mục 3.5).

**File đổi:** `src/lib/retrieval.ts` (PPR + gate + danh sách hyde), `src/lib/agents/researcher.ts`
(`hydeAbstracts` + tích hợp CRAG + lessons), `src/lib/config.ts` (flag `retrievalKg`, `hydeOn`),
`scripts/golden-hyde-eval.ts` (đo A/B offline), `docs/golden/hyde-docs.json` + `hyde-ab-2026-11-24.md`.
RG-3 giữ nguyên P3 (không triển khai — hồ sơ RAGS-UPGRADES mục 4).

### 10.5 Nhật ký khôi phục NIM sau khi TB cấp lại key (24/11 — buổi chiều)

**Cấu hình key bền 4 lớp** (gốc rễ sự cố 23/11: key không nằm ở BẤT KỲ lớp nào trong 4):
1. `.env` + `.env.local` (mirror chống daemon ghi đè `.env`)
2. `.env-guard-backup` — nguồn khôi phục chuẩn của guard
3. `scripts/ts-env-restore.sh` `ENV_KEYS` — hạt giống sống sót recycle (đây chính là chỗ sót
   key lần trước: script re-seed không mang NIM_API_KEY nên backup bị xoá là mất key vĩnh viễn)
4. Guard tự chữa mỗi 15s: hàm mới `protectNimKey()` trong `src/lib/env-guard.ts` (+ parity
   `scripts/env-guard.sh`) — env sống mất key + backup có → khôi phục NGAY, không chờ boot
   reseed; live đổi giá trị → gieo backup. Muốn xoá/đổi key CHỦ ĐÍCH: sửa đồng thời 3 file trên.
   Kèm: `src/lib/embed.ts` in cảnh báo đúng 1 lần khi `provider=nim` mà thiếu key — vá chỗ
   sink im lặng xuống local-hash khiến sự cố 23/11 âm thầm tới 1 ngày sau mới phát hiện.

**Re-embed toàn kho về MỘT thế hệ NIM 2048** (quy tắc GRAPHRAG-UPGRADE mục 3, bài học F4):
- Vá lỗi khi đang chạy (kịp trước khi tạo thế hệ lỗi): `reembed-nim.ts` dựng text theo format
  BB 21.1 cũ (`title — venue năm`) ≠ ingest hiện tại RB 4.3 (`[domain · venue · năm] title`) →
  re-embed theo script cũ sẽ tạo 2 thế hệ FORMAT trong cùng index (node ingest từ 15/11 đều
  mang prefix). Đã sửa script khớp kì tự ingest rồi chạy lại từ đầu: **1.770/1.781 node ok**;
  11 node bị NIM content filter 422 chặn oan (đúng hiện tượng 15/11 — 9 node); node lỗi để
  `embed=NULL` → mọi đường đọc (dense/PPR gate) bỏ qua, an toàn.
- Phát hiện lỗ hổng thứ 2 (ai cũng bỏ sót): 289 vector cộng đồng Leiden + 5 domain digest vẫn
  là thế hệ local-hash (chấm 17/11 — cosine 1.0000 với local-hash tái tạo) → router `dự báo`
  sẽ sai thế hệ NGAY khi query chuyển NIM. Viết `scripts/reembed-nim-aux.ts`: 286/289 cộng
  đồng + 5/5 digest re-embed NIM; 3 cộng đồng bị 422 → xoá vector stale (globalTopCommunities
  đã bỏ qua embed null — hành vi xác định thay vì sai thế hệ âm thầm).
- `pgvector-upgrade.ts` chạy lại: cột vec halfvec(2048) backfill 1.770 node + HNSW + fts/GIN
  nguyên vẹn (fts không phụ thuộc embed).

**Đo lại trên kho NIM (cùng ngày, cùng qrels rubric-3muc-v1 · 50 câu đã chấm):**
- RG-1: PPR ≡ BFS tuyệt đối lần nữa (rel@6 v2 51.0%, nhân quả 52.4% — giống hệt nhau trong
  `baseline-2026-11-24-nim-{ppr,bfs}.md`) → đồ thị sao-hình quanh node stub (91% không có cạnh
  ra) chưa cho PPR phát huy; tiêu chí "không giảm" giữ nguyên; cơ chế sẵn sàng khi độ phủ
  nguồn thật tăng.
- v1 tụt 69.3% (15/11) → 56.0% KHÔNG phải retrieval suy sụp: qrels đóng băng tại snapshot
  1.086 nguồn trong khi kho đã 1.766 nguồn — 26% top-6 của v1 là nguồn mới CHƯA TỪNG ĐƯỢC
  CHẤM (đã đếm trong RetrievalEval 2 run hôm nay) → tính 0 oan. Kiểm soát staleness (rel@6
  chỉ trong vũ trụ nguồn đã chấm): **v1 56.0% / v2 61.0% (+5pp cho v2)** — đúng hình 15/11
  (v2 nuôi pool lớn + grade-2 88% vs 86%).
- HyDE A/B trên kho NIM (`hyde-ab-2026-11-24-nim.md`, cache hyde-docs.json — 0 call GLM):
  50.6% → 49.4% (−1.2pp, 4↑/5↓; grade-2 92.9→85.7) — ngược với +7.7pp hôm trước trên kho
  local-hash yếu: lợi ích HyDE hôm qua phần lớn là sản phẩm phụ của nền embed yếu. Cơ chế
  pipeline là CÓ ĐIỀU KIỆN (chỉ sinh khi grader THIẾU — câu đã đủ nguồn không tốn call, không
  thêm danh sách) nên A/B toàn corpus là thước bi quan. **Quyết định để TB**: giữ
  `RETRIEVAL_HYDE=1` (mặc định) + theo dõi lessons `hyde` trong `collect_v2_diag` các lượt
  pipeline thật; nếu không thấy giá trị → `RETRIEVAL_HYDE=0` (flag sẵn sàng, rollback 1 biến).
- Việc kế tiếp để có baseline chính thức sạch: bù qrels 30 câu + re-grade các nguồn mới xuất
  hiện trong top-6 (khi hạn mức GLM nguội) rồi chạy lại `golden-set-eval.ts` — đến lúc đó
  69.x% và 56% mới so trực tiếp được.

**Kiểm chứng sau triển khai:** dev server restart — NIM_API_KEY vào process env mọi worker
(xác minh qua `/proc/*/environ`); smoke retrieval câu nhân quả khớp chủ đề (kgpath hit, top-6
đúng đề tài); Agent Browser golden path: dashboard → hàng chờ → Cổng 2 (2 bài: RAGS-04 8.73 +
Rescorla-Wagner) → dialog toàn bài → song ngữ → editor VI prefill khớp tuyệt đối contentVi
22.108 ký tự (tính năng 9bc4750 nguyên vẹn sau nâng cấp guard/embed); footer sticky mobile
(bottom = viewport); lint sạch. Ghi chú đo: 3 file baseline/hyde cũ của kho local-hash giữ
tên đuôi `-localhash` để đối chiếu, không ghi đè.

**File đổi:** `.env` + `.env.local` + `.env-guard-backup` (không vào git — .env* bị ignore),
`scripts/ts-env-restore.sh`, `scripts/env-guard.sh`, `src/lib/env-guard.ts`, `src/lib/embed.ts`,
`scripts/reembed-nim.ts` (vá format), `scripts/reembed-nim-aux.ts` (mới),
`docs/golden/baseline-2026-11-24-nim-{ppr,bfs}.md`, `docs/golden/hyde-ab-2026-11-24-nim.md`,
`docs/golden/hyde-ab-2026-11-24-localhash.md` (đổi tên từ bản hôm trước).

## 11. Danh sách KHÔNG xây (và lý do — dùng cho series)

1. **Microsoft GraphRAG index đầy đủ** — LLM-extract từng document phá budget 40; edges của ta đã
   lấy từ metadata (cites, uses_method) idempotent theo `refId`.
2. **LazyGraphRAG** — giá trị cốt lõi là hoãn chi phí LLM index sang query-time; ta đã hoãn sẵn
   bằng metadata-edges + community đêm. Thêm nó là trùng lặp.
3. **Deep-research agent nhiều vòng** — pipeline đã có factcheck + 3 cổng duyệt chặn sau;
   CRAG-lite đủ cho nhu cầu biên tập.
4. **ColPali trước P1** — chưa có fulltext; cần đánh giá chi phí hạ tầng vision encoder trước.

## 12. Nguồn dữ liệu Kaggle (thêm 15/11/2026)

TB cấp riêng một Kaggle PAT (env `KAGGLE_PAT`, đã lưu `.env` + `.env.local`, đã xác minh API
`/api/v1/datasets/list` hoạt động). Hai vai trò:

1. **Tra cứu dữ liệu theo yêu cầu** — agent có thể tìm dataset liên quan đề tài (ví dụ: bài viết
   cần số liệu thực nghiệm). Chưa có provider ingest — chỉ tra cứu thủ công qua API khi cần.
2. **Dự phòng GPU tương lai** — nếu spike P3 (ColPali) hay thử nghiệm(series) cần GPU, notebook
   Kaggle là lựa chọn không tốn thêm hạ tầng.

Nếu sau này nâng Kaggle thành provider ingest chính thức: thêm `sourceKind="dataset"`, tính lại
`trustHeuristic` (Kaggle không có DOI — dedupe bằng slug + version), và ghi nhận trong bảng
IngestionQuery. Chưa làm ở P0 — tránh tràn phạm vi.
