# Baseline golden set — 2026-11-24 (runId `golden-2026-11-24T08-25`)

- Câu hỏi: 50/80 đã có qrels (judge `rubric-3muc-v1`)
- Snapshot kho lúc soạn: 1086 nguồn · đo TIER 0–1 thuần (0 LLM call)
- Chỉ số CHÍNH: **relevance@6** = tỷ lệ nguồn top-6 đạt grade ≥ 1 theo qrels (RB 8.3)

## Tổng thể (v1 vs v2)

| Chỉ số | v1 (cũ) | v2 (P0+P1) |
|---|---|---|
| relevance@6 (CHÍNH) | 25.7% | **31.0%** |
| hit-rate mode đầu tiên | 100.0% | 100.0% |
| tỷ lệ cascade (chẩn đoán) | 0.0% | 0.0% |
| có nguồn grade-2 trong top-6 | 70.0% | 78.0% |
| số nguồn trung bình trả về | 6.0 | 21.7 |
| chi phí LLM/câu | 0 | 0 (TIER 0–1 thuần) |

## Theo domain (relevance@6)

| Domain | v1 | v2 | Δ |
|---|---|---|---|
| formal | 35.0% | 40.8% | +5.8pp |
| life | 26.7% | 32.5% | +5.8pp |
| social | 5.0% | 8.3% | +3.3pp |

## Theo loại câu hỏi (relevance@6)

| Loại | n | v1 | v2 | Δ |
|---|---|---|---|---|
| mô tả | 28 | 25.0% | 29.8% | +4.8pp |
| nhân quả | 21 | 27.8% | 34.1% | +6.3pp |
| dự báo | 1 | 0.0% | 0.0% | +0.0pp |

## Ghi chú / việc kế tiếp

- Ngưỡng chấp nhận P1/P2 chốt SAU baseline này (RB 10) — không đặt trước.
- TB spot-check 10% qua `spot-check.md` trước khi tin số liệu (RB 8.2).
- rerank + CRAG-lite (TIER 3) không đo ở đây — theo dõi qua shadow mode trong pipeline thật (RetrievalEval kind=shadow).
- Câu `dự báo` còn rất ít (2/80) — bổ sung sau khi P2 digest 2 tầng chạy.