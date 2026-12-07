#!/bin/bash
# Tự phục hồi VI cho 2 bài ch9 còn thiếu (TB 07/12):
#   - 8  (7234a67d…): autoVi chết sau fetch-cắt, translateArticle dính bão 429/CJK
#   - 9  (cf250842…): cover đã minh hoạ tay xong → dịch mới kèm ảnh
#   - 17: đã đủ VI cache — không đụng
# Log: /tmp/render/recover-ch9.log
set -u
cd /home/z/my-project/the-source

LOG=/tmp/render/recover-ch9.log
echo "[ch9 $(date +%H:%M:%S)] bắt đầu vòng fix-vi" >> $LOG
for j in $(seq 1 12); do
  env -u DATABASE_URL bun scripts/tmp/fix-vi-17-8-9.ts >> $LOG 2>&1
  ok=$(env -u DATABASE_URL bun -e "
import { db } from './src/lib/db'
let ok = true
for (const id of ['7234a67d-f09b-4f53-ad0f-a5abea2a4963','cf250842-c32e-45e8-b8e2-95f0a29ae53c']) {
  const a = await db.article.findUnique({ where: { id } })
  const imgVi = [...(a.contentVi ?? '').matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  if ((a.contentVi ?? '').length < 1000 || imgVi < 1) ok = false
}
console.log(ok ? 'VI-OK' : 'VI-NO')
await db.\$disconnect()
" 2>/dev/null | tail -1)
  if [ "$ok" = "VI-OK" ]; then echo "[ch9 $(date +%H:%M:%S)] lượt $j: VI 8+9 ĐẦY — hoàn tất" >> $LOG; exit 0; fi
  echo "[ch9 $(date +%H:%M:%S)] lượt $j chưa đủ — nghỉ 5'" >> $LOG
  sleep 300
done
echo "[ch9 $(date +%H:%M:%S)] ⚠ 12 lượt fix-vi chưa xong — dừng để TB xem log" >> $LOG
exit 1
