# Nâng cấp từ 2 bài RAGS (24/11/2026) — RAGS-01 & RAGS-02

> Hồ sơ ứng dụng nội dung 2 bài đã xuất bản 22/11 vào kiến trúc retrieval/database của THE SOURCE.
> Đánh số mục dạng **RG.n** (RAGS-Gleanings) để phân biệt với RB của `docs/RETRIEVAL-ROADMAP.md` —
> tài liệu này là PHỤ LỤC của roadmap, không thay đổi bất kỳ ràng buộc RB nào.
>
> Nguồn 2 bài (đã duyệt + TRANSLATION-REVIEWER soát, EN + VI, `published`):
> - **RAGS-01** — "Beyond Vector Search: How Hippocampal Memory Indexing Enhances Multi-Step Query
>   Processing" (slug `beyond-vector-similarity-how-hippocampal-memory-indexes-transform-multi-step-que`)
> - **RAGS-02** — "Why LLM-Generated Document Embeddings Outperform Direct Question Embeddings in
>   Retrieval Tasks" (slug `why-llm-generated-document-embeddings-outperform-direct-question-embeddings-in-r`)
>
> Trạng thái: **PHÂN TÍCH XONG — CHƯA TRIỂN KHAI.** Chờ TB duyệt phạm vi (câu hỏi mở từ phiên phân
> tích: làm RG-1 + RG-2 cùng lúc hay từng mục). Toàn bộ số liệu dưới đây đo trực tiếp từ DB ngày
> 24/11/2026.

## 0. Tóm tắt 1 trang

| # | Nâng cấp | Từ bài | LLM call | Việc cần làm | Xếp |
|---|---|---|---|---|---|
| RG-1 | Personalized PageRank thay BFS trong `kgPathList` + relevance gate từng hop | RAGS-01 | **0** | Sửa thân `kgPathList` (~60 dòng) | **đề xuất đầu** |
| RG-2 | HyDE có điều kiện trong vòng CRAG-lite (danh sách RRF thứ 6) | RAGS-02 | ≤ 2/project (chỉ khi grader THIẾU) | Mở rộng `rewriteQueries` + thêm 1 danh sách fuse | **đề xuất kế tiếp** |
| RG-2b | Chiến lược embedding theo loại câu hỏi (conceptual→HyDE, temporal→digest+FTS) | RAGS-02 | 0 (chỉ logic nhánh router) | Gộp chung RG-2 | kèm RG-2 |
| RG-3 | Lớp node concept từ OpenAlex topics (đồ thị 2 lớp, cạnh `covers`) | RAGS-01 | 0 (API metadata) | Backfill + schema edge mới | P3 nghiên cứu |
| — | 4 ý khác trong 2 bài bị LOẠI (xem mục 6) | cả hai | — | — | không xây |

Nguyên tắc xuyên suốt (khớp 4 ràng buộc roadmap): mọi nâng cấp phải chạy bên trong pipeline
researcher hiện có, không thêm pha mới, không phá budget/cap, rollback được bằng flag.

## 1. Hiện trạng đối chiếu (đo trực tiếp 24/11/2026)

Số liệu kho (truy vấn `groupBy` trên GraphNode/GraphEdge/Source):

- **19.808 node** = 19.793 `paper` + 15 `theme` — đồ thị hiện **1 lớp thực thể** (schema cho sẵn
  `kind: paper|concept|method|dataset|metric|person|theme` nhưng chỉ paper/theme đang có dữ liệu).
- **19.947 cạnh, 100% rel `cites`** — `uses_method` hiện có 0 dòng trong DB (kgPathList query cả
  hai rel nhưng thực tế chỉ cites tồn tại).
- **290 cộng đồng Leiden** distinct; **1.766 nguồn**; **589 nguồn có `openalexId`** (tăng từ ~382
  ở phiên phân tích trước — kho đang lớn nhanh).

Baseline golden set 15/11 (`docs/golden/baseline-2026-11-15.md`, 50/80 câu đã có qrels) — đây là
sàn so sánh cho mọi đo lặp lại của RG-1/RG-2:

| Nhóm | n | v1 | v2 (hiện tại) | Ghi chú |
|---|---|---|---|---|
| relevance@6 toàn bộ | 50 | 69.3% | 67.7% | chênh −1.6pp < sai số ~±7pp → không giảm |
| rel@6 câu **mô tả** | 28 | 72.6% | 70.8% | nhóm RG-2 nhắm |
| rel@6 câu **nhân quả** | 21 | 65.9% | **65.1%** | nhóm RG-1 nhắm — thấp nhất 3 nhóm, nhiều dư địa nhất |
| hit-rate mode đầu | 50 | 100% | 98% | gần bão hoà trên kho hiện tại |
| nguồn trả về/câu | 50 | 6.0 | 19.2 | pool v2 dày 3× — tầng rerank/writer hưởng |

Vị trí điểm cắm trong code (đã xác minh còn đúng):

- `src/lib/retrieval.ts` — `kgPathList` (BFS 2-hop, seed `vectorTopK` k=4, bậc ≤ 10, take 2000
  cạnh/hop), `hopNeighborList`, `rrfFuse(lists)` (k=60, fuse ở tầm source), `retrieveForQuestions`
  (router mềm + gộp 5 danh sách), `embedQueryCached` (embed query `input_type="query"`).
- `src/lib/agents/researcher.ts` — CRAG-lite: `gradeSources` (grader gộp 1 call) → `rewriteQueries`
  (1 call, câu EN) → re-retrieve thuần; cap `RESEARCHER_CALL_CAP = 8`; **đã có relevance gate cuối
  pool** từ 23/11 (bài học CSS-2026-11-3: bỏ ứng viên cosine < 0.35 với MỌI câu hỏi, chỉ khi pool
  sau lọc ≥ 6). `rerankCandidates` (1 call/project, SAU CRAG).
- `src/lib/embed.ts` — `embedOne(text, "query"|"passage")` — corpus embed passage, query embed query.

## 2. RG-1 — Personalized PageRank thay BFS trong kgPathList (từ RAGS-01)

### 2.1 Bài viết nói gì

RAGS-01 tóm lược STAR-RAG/HippoRAG: hippocampus lập "chỉ mục bộ nhớ" bằng cách **lan toả tín hiệu
từ seed trên đồ thị** (Personalized PageRank) thay vì duyệt trơn — node được nhiều paper trong vùng
seed trích dẫn sẽ lên điểm, node rìa không bao giờ được nhắc thì rơi khỏi top. Số liệu bài nêu:
**−34% kết quả không liên quan, +28% chính xác câu multi-hop** (đo trên benchmark của họ, không
phải của ta — chỉ lấy làm giả thuyết, phải đo lại trên golden set). Điểm rủi ro bài nêu rõ:
"memory-induced degradation" — lan toả có thể trôi tới vùng lệch chủ đề → phải kèm **relevance
gating** sau mỗi bước mở rộng.

### 2.2 Đối chiếu hiện trạng — điểm yếu chính xác của BFS hiện tại

`kgPathList` (retrieval.ts): seed 4 paper → BFS 2-hop qua cạnh `cites` có hướng, mọi node chạm
được xếp theo **thứ tự hop** (seed → hop1 → hop2), không phân biệt node **hub** (được 20 paper
trích) với node rìa (được trích 1 lần). Danh sách này vào `rrfFuse` — vị trí trong list quyết
điểm RRF, tức BFS hiện xếp node rìa hop-2 cao hơn node hub chỉ vì nó ở hop 1. Với 19.947 cạnh,
2-hop từ 4 seed có thể chạm ~100 node — RRF nhận danh sách phẳng, nhiễu lan theo đúng kiểu
"memory-induced degradation" mà RAGS-01 mô tả.

### 2.3 Thiết kế cắm vào code

Giữ nguyên interface `kgPathList(query, {qv, seedK, hops, degreeCap})` — chỉ thay thân:

1. **Seed** (như cũ): `vectorTopK(query, 4–6, {kind:"paper", qv})` + trọng số khởi đầu theo rank
   seed (cosine chuẩn hoá hoặc `0.85^rank`) — seed tốt "kéo" phân bố mạnh hơn.
2. **Nạp subgraph**: giữ vòng mở 2-hop như hiện tại (take 2000 cạnh/hop — truy vấn Prisma không
   đổi) → xây adjacency map trong JS.
3. **Power iteration**: `p(t+1) = 0.15·s + 0.85·M·p(t)` trên cạnh **cites có hướng src→dst**
   (paper B được nhiều A trong vùng trích dẫn → điểm B dồn), 15–20 vòng hoặc early-stop khi
   Δ < 1e-6.
4. **Trả về**: top ~24 node theo điểm PPR → ánh xạ sourceId (bỏ stub như cũ) → danh sách kgpath
   thay bằng thứ tự PPR. `rrfFuse` nhận list bất kỳ — **không sửa gì tầng fuse**.

Chi phí thực thi: 20k cạnh × 20 vòng ≈ 400k phép cộng — **mili-giây trong JS thuần, 0 LLM call,
0 schema change, 0 API ngoài**. Lưu ý thực tế DB: cạnh hiện 100% `cites` — PPR chạy đúng luôn,
không cần xử lý `uses_method` (khi sau này có, công thức giữ nguyên vì cũng chỉ là cạnh có hướng).

### 2.4 Relevance gate TỪNG HOP (kèm bắt buộc của RG-1)

`researcher.ts` **đã có** gate cuối pool (23/11, cosine ≥ 0.35 với câu hỏi, chỉ bỏ lệch hoàn toàn).
Nâng cấp theo RAGS-01: gate **bên trong** `kgPathList` — node PPR chạm được phải
`cosine(qv, nodeEmbed) ≥ 0.3` (ngưỡng khởi đầu, chốt sau đo) mới vào danh sách → chống
memory-induced degradation **tại nguồn**, danh sách vào RRF sạch hơn (ảnh hưởng điểm fuse chứ
không chỉ lọc cuối pool). `parseEmbed` + embed node đã có sẵn — 0 chi phí thêm. Gate cuối pool ở
researcher.ts **giữ nguyên** — hai lớp không trùng chức năng (một cái lọc danh sách đồ thị, một
cái lọc pool tổng sau khi trộn mọi mode).

### 2.5 Đo & tiêu chí

- rel@6 nhóm **nhân quả**: 29 câu golden (21 câu đã có qrels — đủ so v1/v2), chạy
  `scripts/golden-set-eval.ts` trước/sau trên cùng snapshot.
- Chẩn đoán kèm: tỷ lệ cascade mode kgpath, số nguồn grade-2 nhóm nhân quả (metric "chất lượng
  cao" đã dùng ở baseline), AgentRun `collect_v2_diag` thêm `kg:{ppr:true}`.
- Tiêu chí đề xuất: rel@6 nhân quả **không giảm** + grade-2 tăng. Ngưỡng chốt SAU khi có số (RB 10).
- Rollback: `RETRIEVAL_MODE=v1` (tắt toàn đường v2) — hoặc flag con `RETRIEVAL_KG=ppr|bfs` nếu muốn
  tắt riêng (một biến đọc trong `kgPathList`, chi phí 5 dòng).

## 3. RG-2 — HyDE có điều kiện trong CRAG-lite (từ RAGS-02)

### 3.1 Bài viết nói gì

RAGS-02 tóm lược HyDE: **embedding tài liệu giả định do LLM sinh** vượt embedding câu hỏi trực
tiếp — vì hai embedding cùng nằm trong "miền passage" (phân phối đối xứng), trong khi câu hỏi ngắn
và abstract dài lệch miền lexical. Điểm gãy bài nêu: câu **temporal** (trả lời phụ thuộc mốc thời
gian) — tài liệu giả định dễ bịa sai sự kiện theo thời gian → không dùng HyDE cho nhóm này.

### 3.2 Đối chiếu hiện trạng — khoảng trống chính xác

- Query đi `embedOne(q, "query")` (`embedQueryCached`), corpus `"passage"` — đúng chuẩn NIM nhưng
  vẫn bất đối xứng miền: câu rewrite EN 8–15 từ vs abstract 100–300 từ.
- CRAG-lite hiện có `rewriteQueries` = query expansion **thuần lexical** (thêm từ khoá đồng nghĩa)
  — KHÔNG tạo "tài liệu" để embed passage. Đây là đúng khoảng trống HyDE lấp.
- `rrfFuse` nhận list bất kỳ + `PerQuestionResult.lists` là struct mở — thêm danh sách thứ 6
  không phải sửa tầng fuse.

### 3.3 Thiết kế cắm vào code

Cắm đúng **bước rewrite của CRAG-lite** trong `collectSourcesV2` (researcher.ts), chỉ khi grader
trả THIẾU:

1. **Sinh tài liệu giả định**: mở rộng prompt `rewriteQueries` (hoặc call riêng trong cùng cap) —
   cho MỖI câu thiếu, sinh 1 hypothetical abstract **~120 từ, tiếng Anh** ("bài báo lý tưởng trả
   lời câu này: phương pháp + kết quả + bối cảnh"). Tiếng Anh vì corpus tiếng Anh (bài học
   HEALTH-2026-11 đã chứng minh query VI phải đưa về EN). ~120 từ ≈ độ dài abstract kho — đối xứng
   phân phối passage đúng tinh thần RAGS-02.
2. **Embed**: `embedOne(hydeText, "passage")` — input_type **passage**, KHÔNG dùng "query" — đây
   là chi tiết quyết định việc HyDE có hoạt động hay không.
3. **Truy vấn**: `vectorTopK` bằng chính vector HyDE (đường dense nhưng seed bằng vector giả định)
   → danh sách `hyde` riêng → tham gia RRF thứ 6:
   `rrfFuse([kgpath, globalList, dense, neighbors, lex, hyde])` — router mềm "mọi danh sách góp
   phần" giữ nguyên triết lý, HyDE CỘNG thêm tín hiệu chứ không thay dense.
4. `PerQuestionResult.lists` thêm `hyde: string[]`; log AgentRun lessons thêm
   `hyde: {used: true, round: 1}`.

**Chi phí & cap:** mỗi vòng THIẾU = grader 1 + rewrite 1 + hyde 1 = 3 call; tối đa 2 vòng → ≤ 6,
+ rerank 1 = 7 ≤ 8 (RESEARCHER_CALL_CAP — thoả RB 7). Chỉ đắt khi thật sự THIẾU (baseline hiện
thấy phần lớn project ĐỦ sau vòng 0 — chi phí tăng có điều kiện, không phải mặc định).

### 3.4 RG-2b — chiến lược theo loại câu hỏi (0 chi phí, thuần nhánh)

| Loại câu | Đường chính | HyDE? | Lý do |
|---|---|---|---|
| mô tả (conceptual) | dense + neighbors + HyDE | **bật** | đúng miền mạnh nhất của HyDE (RAGS-02) |
| nhân quả | kgpath (PPR sau RG-1) | không | đồ thị đã mạnh hơn — không nhân call |
| dự báo (temporal) | digest + FTS lexical | **không** | điểm gãy temporal bài nêu — digest 2 tầng + ts_rank đã lo |

Nhánh này chỉ là điều kiện trong code chọn có sinh HyDE hay không theo `qType` — không thêm call,
không thêm flag.

### 3.5 Đo & tiêu chí

- rel@6 nhóm **mô tả**: 49 câu golden (28 có qrels) — A/B bật/tắt HyDE trên cùng snapshot (flag con
  `RETRIEVAL_HYDE=1` để rollback riêng không động RG-1).
- Chẩn đoán kèm: tỷ lệ vòng CRAG THIẾU→ĐỦ sau khi có HyDE (AgentRun `crag`), số call/project trung
  bình tăng bao nhiêu.
- Tiêu chí đề xuất: rel@6 mô tả tăng ≥ +2pp và call trung bình ≤ +1,5/project — ngưỡng chốt sau số
  (RB 10).

## 4. RG-3 (P3 nghiên cứu) — lớp node concept từ OpenAlex topics

RAGS-01 mô tả đồ thị index 3 lớp concepts–relations–instances. Hiện trạng chỉ có 1 lớp paper
(+ 15 theme node trang trí). Thiết kế nếu làm:

- **Node concept** từ OpenAlex `topics/concepts` của từng source — 0 LLM (thuần metadata API).
- `Source.raw` hiện KHÔNG lưu topics (chỉ lastSeen/provider/refCount) → phải re-fetch:
  589/1.766 nguồn có `openalexId` gọi trực tiếp works API; ~1.177 còn lại tra qua title-search
  (chậm hơn, chú ý rate-limit + pacing).
- Cạnh mới `covers` (paper → concept), idempotent theo `refId` (quy tắc upsert như `cites`).
- Khối lượng ước tính: ~200–400 concept node riêng biệt + 1.766 cạnh covers — nhỏ so với 19.947
  cạnh hiện có.
- Lợi ích triển vọng: seed router câu mô tả bằng concept; PPR lan qua `covers` tăng recall theo
  chủ đề; mode global có thể gom theo concept thay vì chỉ cộng đồng.

**Xếp P3** (không phải P0/P1/P2): chi phí backfill API chỉ đáng trả khi đã có câu hỏi golden nào
chỉ trả được nhờ lớp concept (hiện 80 câu chưa có) — ưu tiên RG-1/RG-2 đo xong trước. Đây là spike
nghiên cứu đúng nghĩa RB 10-P3, không cam kết.

## 5. Tác động database của từng mục

| Mục | Schema | Bảng mới | Ghi chú migration |
|---|---|---|---|
| RG-1 | không đổi | không | thuần logic trong `retrieval.ts` |
| RG-2 | không đổi | không | mở rộng prompt + struct `lists` (JSON tự do trong RetrievalEval) |
| RG-3 | thêm rel `covers` (dữ liệu, không đổi model — GraphEdge.rel là String) | không | backfill API idempotent theo refId; `GraphNode.kind="concept"` đã cho sẵn |

Điểm "nâng cấp kiến trúc database" duy nhất thật sự từ 2 bài là RG-3 (mục 4) — và nó được xếp P3
có chủ đích: mọi phần còn lại của 2 bài ứng vào **truy vấn/thuật toán**, không cần đụng schema.

## 6. Những ý KHÔNG lấy từ 2 bài (và lý do — đối chiếu RB)

| Ý trong bài | Lý do loại |
|---|---|
| Đồ thị LLM-extract đầy đủ (STAR-RAG gốc trích xuất bằng LLM) | LLM-extract từng document phá budget 40 — RB 11.1 đã loại từ trước; cạnh metadata OpenAlex thay thế đủ |
| Multi-agent embedding theo khía cạnh (RAGS-02 đề cập) | mỗi khía cạnh 1 call → phá cap researcher 8 (RB 7) |
| Temporal-aware embedding model | corpus abstract + digest 2 tầng (RB 6) + FTS ts_rank đang đủ cho câu dự báo; kho abstract không mang mốc thời gian chi tiết để model temporal có cây để bám |
| Evidence-linked memory (RAGS-01 nhắc) | **đã có sẵn**: `ArticleSource.claimText/quote/roleInArg` — xây thêm là trùng lặp |

## 7. Thứ tự triển khai đề xuất & tiêu chí hoàn thành

| Bước | Việc | LLM | ước lượng | Đo nghiệm thu | Rollback |
|---|---|---|---|---|---|
| 1 | RG-1 PPR + gate từng hop trong `kgPathList` | 0 | ~1 ngày code + 1 chạy eval | rel@6 nhân quả 29 câu không giảm, grade-2 tăng | `RETRIEVAL_MODE` / flag con |
| 2 | RG-2 HyDE + RG-2b nhánh theo loại câu | ≤2/project có điều kiện | ~nửa ngày code + eval A/B | rel@6 mô tả tăng ≥2pp, call ≤ +1,5/project | flag con `RETRIEVAL_HYDE` |
| 3 | RG-3 concept node | 0 (API) | spike P3 | báo cáo đánh giá sau spike | — idempotent xoá được |

Lý do RG-1 trước RG-2: 0 chi phí LLM → đo được ngay trên 21 câu nhân quả có qrels, kết quả sạch
không nhiễu bởi biến LLM; RG-2 có biến LLM (HyDE sinh mỗi lần khác nhau) → cần sàn RG-1 đã chốt
trước để QUY CÔNG đúng. Cả hai đều chạy trong pipeline researcher hiện có — không thêm pha cron.

Shadow mode (RB 8.4) giữ nguyên: RG-1 thuộc TIER 0–1 thuần → tự được đo shadow trong pipeline
thật; RG-2 thuộc TIER 3 (có LLM) → chỉ đo offline theo đợt trên golden set, đúng quy tắc roadmap.

## 8. Checklist tuân thủ ràng buộc roadmap

1. **Budget LLM 40/project** — RG-1: 0 call. RG-2: nằm gọn trong cap researcher 8 (tối đa 7 gồm
   rerank). ✅
2. **Pipeline batch (cron/tay)** — không thêm pha, mọi thay đổi nằm trong `collectSourcesV2` và
   `retrieveForQuestions`. ✅
3. **Corpus abstract** — HyDE sinh ~120 từ đối xứng độ dài abstract (không cần fulltext). ✅
4. **3 loại câu hỏi biết trước** — RG-1 gắn nhân quả, RG-2 gắn mô tả, dự báo không đụng (đã có
   digest + FTS). ✅
5. **RB 9.6 rollback** — RG-1 ăn theo `RETRIEVAL_MODE`; RG-2 thêm flag con riêng để A/B độc lập. ✅
6. **RB 10 ngưỡng sau số liệu** — mọi ngưỡng trong hồ sơ này là "đề xuất khởi đầu", chốt sau khi
   chạy lại golden eval. ✅

## 9. Câu hỏi chờ TB quyết định

1. Triển khai RG-1 + RG-2 **cùng lúc** hay **từng mục** (đề xuất: RG-1 trước — xem lý do mục 7)?
2. Có duyệt luôn RG-3 làm spike P3 sau khi RG-1/RG-2 đo xong, hay đóng hồ sơ ở RG-1/RG-2?

---

*Hồ sơ này nên đọc kèm `docs/RETRIEVAL-ROADMAP.md` (ràng buộc RB), `docs/SERIES-RAG-SYSTEMS.md`
(bản đồ hệ RAG — HyDE/HippoRAG đã nằm ở đó ở dạng 1 dòng), và `docs/golden/baseline-2026-11-15.md`
(sàn số liệu). Khi triển khai RG-1/RG-2: cập nhật nhật ký triển khai ở mục tương ứng của roadmap
(như đã làm với P0/P1/P2), không sửa file này trừ khi thiết kế thay đổi.*
