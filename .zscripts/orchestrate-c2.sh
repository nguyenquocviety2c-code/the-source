#!/bin/bash
# ORCHESTRATE-C2 (TB 28/11) — điều phối agent viết bài Cổng 2 cho 3 đề tài TB vừa duyệt Cổng 1.
# Chạy TUẦN TỰ (mỗi lúc 1 đề tài) để không tạo bão 429 LLM; mỗi pha research:
# collect → outline → draft_en → fact_check → editorial_review (3 reviewer) → gate2_package
# (AUTO-VI: bài đạt ≥ 8 tự mở job dịch + soát VI ngay khi lên Cổng 2).
# Output: /tmp/c2-orchestrate.log
set -u
cd /home/z/my-project
# AUDIT 08/12 (C-01) — API yêu cầu phiên: login trước bằng mật khẩu TB trong env,
# đèo cookie jar cho mọi lệnh gọi sau (nhịp giống docs/CRON-JOBS-BACKUP.md).
: "${TB_PASSWORD:?TB_PASSWORD chưa đặt trong env — nạp .env trước khi chạy}"
CJ=/tmp/ts.orchestrate.c2.cookies
LOGIN=$(curl -s -c "$CJ" -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" -d "{\"password\":\"$TB_PASSWORD\"}")
echo "=== login: $LOGIN"
PIDS=(
  "7a15cd7d-08d2-4e2a-9327-9f5e5b083d3a" # RAGS-06 Self-RAG
  "2b9bd4a3-50b1-4cc4-ae4a-02994fd740e1" # RAGS-12 Đo lường RAG
  "3d6ef54a-6b4a-4b15-8150-f2162a5f1b2a" # CSS-2026-11-4 Attention
)
for pid in "${PIDS[@]}"; do
  echo "=== $(date -u +%FT%TZ) START research projectId=$pid"
  curl -s --max-time 3600 -b "$CJ" -X POST http://localhost:3000/api/pipeline \
    -H "Content-Type: application/json" \
    -d "{\"phase\":\"research\",\"projectId\":\"$pid\"}"
  echo ""
  echo "=== $(date -u +%FT%TZ) DONE projectId=$pid"
done
echo "=== $(date -u +%FT%TZ) ALL-ROUNDS-DONE"
