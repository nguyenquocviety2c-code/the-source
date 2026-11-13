# GraphRAG Upgrade — Đánh giá kiến trúc & Lộ trình (11/2026)

## 1. Đánh giá cấu trúc database hiện tại

Kho chính: **Supabase Postgres 17 (ap-south-1)** — 20 bảng, RLS bật, mọi truy vấn qua Prisma.
Media blob: **Cloudflare R2** (chỉ metadata trong bảng `MediaAsset`).

| Thành phần | Bảng | Đánh giá |
|---|---|---|
| Nguồn & trích dẫn | `Source`, `ArticleSource` | ✅ Chuẩn hoá tốt; dedupe 3 khoá (openalexId > doi > arxivId) |
| Đồ thị tri thức | `GraphNode`, `GraphEdge` | ✅ Composite PK (src,dst,rel) idempotent; scope 2 tầng domain/project |
| Vector | cột `embed` (JSON) trên `GraphNode`/`Article` | ⚠️ JSON text — **đã bổ sung** cột `vec vector(512)` + HNSW (mục 3) |
| Cộng đồng | `GraphCommunity` (mới) + `GraphNode.community` | ✅ Mới thêm — Leiden gom đêm |
| Step machine | `Job`, `JobStep` | ✅ Idempotent theo key; hồi sức 30 phút |
| Truy vấn định kỳ | `IngestionQuery` | ✅ `source` giờ là **provider ưu tiên** (openalex/s2/eupmc/arxiv/hf/crossref/auto) |

## 2. Nút thắt cổ chai khi dữ liệu tăng nhanh (đã xử lý 11/2026)

1. **Quét cosine O(N) phía TypeScript** — `vectorTopK` cũ load 5.000 node rồi tính cosine trong TS:
   → 100k node = không khả thi. **Đã xử lý**: pgvector + chỉ mục HNSW, ANN ngay trong Postgres
   (`scripts/pgvector-upgrade.ts`), TS-scan chỉ còn là fallback.
2. **Nạp stub node từng lượt** (2 truy vấn/node khi ingest references):
   → **Đã xử lý**: `bulkEnsurePaperNodes` + `createMany` theo chunk 400 — 6.660 cạnh nạp trong ~30s.
3. **Chỉ có truy vấn cục bộ (local top-k)** — câu hỏi rộng ("xu hướng X là gì") không có mode toàn cục:
   → **Đã xử lý**: cộng đồng Leiden + tóm tắt được embed → `globalTopCommunities` (mục 4).

## 3. pgvector (đã bật)

```bash
bun scripts/pgvector-upgrade.ts   # CREATE EXTENSION vector + cột vec + HNSW + backfill
```

- Source of truth vẫn là cột `embed` JSON (swap-provider, mục 8 Blueprint) — `vec` là bản chiếu tra.
- Mỗi đêm CONSOLIDATE chạy `consolidate:vector_sync` nạp vector cho node mới.
- **Đổi embed model** (local-hash → NIM): đặt `EMBED_PROVIDER=nim`, `NIM_API_KEY=…`,
  `EMBED_MODEL=nvidia/nemotron-3.5-embed-1b`, `EMBED_DIM=2048` → chạy lại script (dựng lại cột
  đúng số chiều) → xoá `embed` của node cũ để pipeline embed lại dần (hoặc chạy seed lại).

## 4. Leiden community detection (đã bật)

`src/lib/leiden.ts` — chạy trong pha CONSOLIDATE 23:00, bước `consolidate:communities`:

- **Louvain modularity** (graphology) + **tinh chỉnh Leiden**: mỗi cộng đồng được tách theo thành
  phần liên thông → bảo đảm tính chất cốt lõi của Leiden (cộng đồng luôn liên thông).
- Node lõi theo bậc (hub tri thức) → `topLabels` (ưu tiên tiêu đề thật, stub chỉ lấp đầy) →
  tóm tắt → embed → bảng `GraphCommunity`.
- `GraphNode.community = scopeKey#c{i}` — ổn định theo kích thước giảm dần.
- Kết quả thật sau nâng cấp: **204 cộng đồng / 4 scope / modularity 0.914 / 9.714 node phân lớp**.

Chế độ truy vấn của Researcher (BB 21.5 mở rộng):

```
local:  vectorTopK (pgvector ANN) → expandHops 1 → subgraph   ← câu hỏi hẹp
global: globalTopCommunities → communityPaperNodes             ← câu hỏi rộng (bổ trợ khi local < 3 nguồn)
```

## 5. Nguồn theo 4 lĩnh vực — hiện trạng & mở rộng (đã triển khai)

| Lĩnh vực | Trước | Sau 11/2026 | Provider chính |
|---|---|---|---|
| Khoa học xã hội (social) | 6 query, Crossref | 8 query | OpenAlex → S2 → Crossref |
| ML / hình thức (formal) | 1 query | 5 query (gồm HF daily trending) | OpenAlex → S2 → arXiv + HF |
| Khoa học sự sống (life) | **0 query — trống** | 4 query | OpenAlex ↔ Europe PMC (journal + preprint bioRxiv/medRxiv) |
| Khoa học ứng dụng (applied) | 1 query | 3 query | OpenAlex → S2 → Crossref |

Chuỗi fallback theo `IngestionQuery.source` (provider ưu tiên) — S2 429 (IP chung) tự rơi về
OpenAlex key premium; toàn bộ connector đều miễn phí trừ OpenAlex (đã có key).

**Còn có thể mở rộng nữa (Phase 3, khi cần):**
- **CORE** (cần key miễn phí) — open-access aggregator mọi lĩnh vực.
- **bioRxiv/medRxiv API riêng** — hiện đã phủ qua Europe PMC (SRC:PRE).
- **PubMed E-utilities** — khi cần PMID khớp Crossref y khoa.
- **OpenAlex referenced_works 2 cấp** — hiện cap 1 cấp/30 ref; BFS 2 cấp cho cộng đồng sâu hơn.
- **RePEc/SSRN** — kinh tế học (social) khi cần policy paper chưa có DOI Crossref.

## 6. Lộ trình khi kho đạt 100k–1M node

| Mốc | Việc | Ghi chú |
|---|---|---|
| 50k node | IVFFlat → HNSW rebuild, `ef_search` tinh chỉnh | HNSW đã dựng sẵn |
| 100k | Leiden incremental (chỉ gom scope đổi trong ngày) | hiện gom toàn kho ~2 phút |
| 200k | Tách read replica Supabase cho truy vấn vector | RLS giữ trên primary |
| 500k | Rerank (NVIDIA NIM ranking hoặc cross-encoder) sau ANN | NIM chưa có rerank endpoint |
| 1M | Cụm cộng đồng đa tầng (Leiden đệ quy theo modularity) | theme node tầng DOMAIN sẵn khung |
