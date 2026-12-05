# Shadow mode — phân tích & quyết định (04/12/2026, K1 đánh giá kiến trúc)

## Số liệu 242 dòng RetrievalEval kind=shadow (15/11 → 03/12)

| Chỉ số | v1 (đường cũ) | v2 (RRF 4 tầng) |
|---|---|---|
| dòng thu | 92 | 150 |
| cặp cùng câu hỏi (đủ cả 2 mode) | 92 | 92 |
| nguồn trung bình/câu | 6.0 | 22.6 |
| hit mode đầu tiên | 100.0% | 100.0% |
| cascade | — | 0.0% |
| **v1 ⊆ v2** (v2 trả đủ mọi nguồn v1 trả) | — | **100.0%** |
| v1 có nguồn mà v2 KHÔNG trả | — | **0.0%** |

Theo loại câu (v2): mô tả 23.4 nguồn TQ (local) · nhân quả 20.3 (kgpath) · dự báo 26.9 (global).

## Đối chiếu golden baseline 04/12 — diễn giải TRUNG THỰC

Baseline mới (tự động, `golden-2026-12-04T05-57`, 50 câu qrels, kho ~1.766 nguồn):

| Chỉ số | v1 | v2 |
|---|---|---|
| relevance@6 (top-6 thuần) | **56.7%** | 51.0% |
| có nguồn grade-2 trong top-6 | 86.0% | **88.0%** |
| nguồn trung bình trả về | 6.0 | 20.3 |

Điểm cần nói rõ, không tô hồng:

- **rel@6 top-6: v1 (dense thuần) nhỉnh hơn v2 (RRF) ~5pp.** Đây là số thật, khớp đúng
  baseline NIM-PPR 24/11 (56.0% → 51.0%) — ghép RRF trộn lexical/láng giềng/kgpath làm
  vài nguồn dense đứng đầu bị đẩy xuống dưới thứ 6.
- Nhưng rel@6 top-6 **không phải vai trò của v2 trong pipeline**: v2 là TẠO POOL ỨNG VIÊN
  (~20 nguồn) cho rerank LLM TIER 3 chọn ra 10–14 nguồn cuối; v1 không có cơ chế pool.
  Sản phẩm đầu ra thật của retrieval là kết quả SAU rerank — chưa có bộ đo riêng cho tầng
  này (từ khóa: golden đo TIER 0–1, không đo TIER 3) — **khoảng trống đánh giá còn lại**.
- **Nhớ lại của pool (điều v2 phải đảm bảo): 100% superset** — mọi nguồn v1 trả đều nằm
  trong pool v2, nên rerank luôn có trong tay ít nhất những gì dense thuần tìm được.
- qrels chấm cố định theo kho ~1.086 nguồn lúc soạn: nguồn NẮP SAU không được chấm →
  tính grade 0 → rel@6 cơ học tụt khi kho lớn dần (11/15: 69.3/67.7 → 12/04: 56.7/51.0)
  — xu hướng chung của cả 2 mode, không phải lùi của riêng v2.

## Quyết định

- **Tắt shadow luôn-bật** — so sánh pool-v1-vs-pool-v2 đã chốt (superset 100%): tiếp tục
  chạy song song mỗi lượt research chỉ tốn gấp đôi retrieval, không thêm thông tin.
- Shadow chuyển sang **flag `RETRIEVAL_SHADOW=1`** (mặc định tắt, `config.shadowOn`) —
  bật lại khi nâng tier retrieval để A/B.
- Golden eval giữ vai trò đo định kỳ top-6 — từ 04/12 chạy tự động hàng tuần trong pha
  CONSOLIDATE (`consolidate:golden_eval`, step theo tuần ISO).
- **Khoảng trống khai báo thật:** chưa có bộ đo đầu-cuối cho TIER 3 (chất lượng nguồn
  sau rerank — thứ Writer thật sự nhận) và chưa có qrels động (nguồn mới được chấm bổ
  sung). Đây là việc kế tiếp nếu muốn đo end-to-end retrieval.
