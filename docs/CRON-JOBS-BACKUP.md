# Cron Jobs — bản lưu tạm gỡ (15/11/2026)

> TB yêu cầu tạm gỡ toàn bộ cron 15/11/2026 (lý do liên quan: quota plan free
> "cron_trigger quota exceeded" bắt đầu chặn lượt chạy). File này lưu đúng định
> nghĩa 7 job để khôi phục nhanh khi cần — đặt lại qua công cụ cron của assistant
> kèm payload y hệt bên dưới.
>
> Lưu ý vận hành sau khi gỡ: pipeline KHÔNG còn tự chạy — INGEST 05:30, SCOUT
> 06:00, RESEARCH 06:30, REVIEW 09:00, PUBLISH 15:00, CONSOLIDATE 23:00 đều
> phải chạy tay (nút ở tab Bảng điều khiển hoặc POST /api/pipeline {"phase":...}).

## 1. P1 INGEST hàng ngày 05:30 VN — job_id 526938

- Schedule: cron `0 30 5 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P1 INGEST hàng ngày (05:30 VN). Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron -X POST http://localhost:3000/api/pipeline -d '{"phase":"ingest"}' (có thể mất 60–180 giây).
  Báo cáo tối đa 5 dòng: số nguồn mới nạp theo từng truy vấn, tổng nguồn mới trong kho, lỗi nếu có.
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 2. P2 SCOUT hàng ngày 06:00 VN — job_id 526939

- Schedule: cron `0 0 6 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P2 SCOUT hàng ngày (06:00 VN). Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron -X POST http://localhost:3000/api/pipeline -d '{"phase":"scout"}' (có thể mất 60–120 giây).
  Báo cáo tối đa 5 dòng: số charter/đề tài đề xuất mới, tổng charter đang chờ, lỗi nếu có.
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 3. P3 RESEARCH hàng ngày 06:30 VN — job_id 528453

- Schedule: cron `0 30 6 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P3 RESEARCH hàng ngày (06:30 VN) — triển khai đề tài được TB duyệt từ Cổng 1. Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron --max-time 1500 -X POST http://localhost:3000/api/pipeline -d '{"phase":"research"}' (có thể mất 5–15 phút: mỗi đề tài ACTIVE → thu thập nguồn → dàn ý → viết bài EN → fact-check → 3 reviewer chấm mù → đóng gói lên Cổng 2; các step đã xong ở lượt trước tự bỏ qua — idempotent).
  Báo cáo tối đa 5 dòng: số đề tài active được xử lý, bài mới lên Cổng 2 / bài revision viết lại, bài bị gác (lý do), lỗi nếu có.
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 4. P4 REVIEW hàng ngày 09:00 VN — job_id 528454

- Schedule: cron `0 0 9 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P4 REVIEW hàng ngày (09:00 VN) — lưới an toàn cho bài kẹt giữa chuỗi (draft / citation_checked / board_review do lỗi lượt 06:30). Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron --max-time 600 -X POST http://localhost:3000/api/pipeline -d '{"phase":"review"}' (chấm lại tối đa 2 bài kẹt: đủ điểm → lên Cổng 2, thiếu → chuyển revision viết lại ở lượt research sau).
  Báo cáo tối đa 5 dòng: các bài đã chấm lại và kết quả, lỗi nếu có.
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 5. P5 CONSOLIDATE đêm 23:00 VN — job_id 526941

- Schedule: cron `0 0 23 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P5 CONSOLIDATE đêm (23:00 VN). Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron -X POST http://localhost:3000/api/pipeline -d '{"phase":"consolidate"}' (có thể mất 1–5 phút tuỳ kho dữ liệu).
  Báo cáo tối đa 5 dòng: số nguồn cũ đã rà (>6 tháng, Crossref rút hồi), số kinh nghiệm/chủ đề được promote, thống kê kho (sources/nodes/edges).
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 6. P6 PUBLISH hàng ngày 15:00 VN — job_id 528455

- Schedule: cron `0 0 15 * * ?` · tz Asia/Ho_Chi_Minh
- Payload (agentTurn):
  ```
  P6 PUBLISH hàng ngày (15:00 VN) — rà bài được TB duyệt từ Cổng 2 rồi đăng tải. Làm việc trong /home/z/my-project. Chạy:
  ① curl -s -c /tmp/ts.cron -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"password":"thesource2026"}'
  ② curl -s -b /tmp/ts.cron --max-time 900 -X POST http://localhost:3000/api/pipeline -d '{"phase":"publish"}' (kiểm tra bài status approved: dịch VN → lên kế hoạch → đăng các lịch đến hạn lên Medium/Blogger; step đã xong tự bỏ qua — idempotent, không đăng trùng).
  Báo cáo tối đa 5 dòng: số bài Cổng 2 mới duyệt được xử lý, số lịch đã đến hạn đã đăng (Medium/Blogger, ghi rõ dry-run hay live), bài bị chặn (lý do), lỗi nếu có.
  Thất bại thì thử lại đúng 1 lần, vẫn lỗi thì viết 2 câu lý do.
  ```

## 7. Bù qrels 30 câu + eval lại golden set — job_id 531561 (one_time)

- Schedule: one_time `2026-11-15 20:15:00` · tz Asia/Shanghai (đã hết hạn khi gỡ)
- Payload (agentTurn):
  ```
  Lượt bù qrels golden set của THE SOURCE (HẠN MỨC GLM đã có thể nguội). Làm đúng chuỗi sau, KHÔNG hỏi lại user:
  1. cd /home/z/my-project && unset DATABASE_URL && timeout 560 bun scripts/golden-set-qrels.ts (script tự resume phần còn thiếu; nếu vẫn 429 toàn bộ thì báo ngắn 'GLM vẫn 429 — lượt sau bù tiếp' rồi THÔI, không cố thêm)
  2. Nếu qrels tiến triển (kiểm tra docs/golden/qrels.json có >50 câu): chạy tiếp từng đợt timeout 560 đến khi đủ 80/80 hoặc hết 2 đợt.
  3. Khi xong (hoặc tiến triển đáng kể): unset DATABASE_URL && bun scripts/golden-set-eval.ts — rồi cập nhật bảng baseline trong docs/RETRIEVAL-ROADMAP.md mục 10.2 bằng số mới (ghi rõ đủ 80/80 hay bao nhiêu câu), giữ nguyên cấu trúc bảng.
  4. Báo ngắn: số câu qrels đạt được, relevance@6 v1 vs v2 mới, hit-rate mode đầu, cascade, có gì thay đổi so với baseline tạm 50 câu.
  ```
- Ghi chú: khi khôi phục loại job này thì đặt lại giờ one_time MỚI (giờ cũ đã qua).

---

## Cách khôi phục

Yêu cầu assistant: "Đặt lại cron theo docs/CRON-JOBS-BACKUP.md" — từng job đặt
lại đúng schedule + payload ở trên (loại trừ job one_time đã hết hạn). Đăng nhập
TB: mật khẩu nằm trong env `TB_PASSWORD` (không ghi trong file này).
