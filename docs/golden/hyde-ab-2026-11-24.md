# HyDE A/B — 2026-11-24 (RG-2 · RAGS-02)

- Nhóm MÔ TẢ golden đã chấm: 28 câu (đều có tài liệu giả định ~120 từ EN, cache `hyde-docs.json`)
- A = hiện trạng (không HyDE) · B = HyDE (danh sách RRF thứ 6, embed passage) — cùng snapshot, 0 call ngoài sinh tài liệu
- Tiêu chí hồ sơ mục 3.5: rel@6 mô tả tăng ≥ +2pp; chi phí pipeline thật (call/project) theo dõi qua shadow

| Chỉ số | A (không HyDE) | B (HyDE) | Δ |
|---|---|---|---|
| relevance@6 (CHÍNH) | 29.8% | **37.5%** | 7.7pp |
| có nguồn grade-2 trong top-6 | 78.6% | 82.1% | 3.6pp |
| số nguồn trung bình | 21.3 | 24.4 | — |
| câu cải thiện / tụt (cặp) | — | 10↑ / 2↓ | — |
