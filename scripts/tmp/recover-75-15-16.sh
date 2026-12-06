#!/bin/bash
# Tự phục hồi 2 việc còn thiếu sau bão 429 (TB 06/12 — 3 charter cuối):
#   1) minh hoạ cover cho IDEA-2026-11-75 (4cd932ba…) — thử lại tối đa 24 vòng, mỗi vòng 5'
#   2) fix-vi cho 75 (dịch lại kèm ảnh) + 16 (VI cache chết) — 34862933… (15) đã đủ
# Log: /tmp/render/recover.log
set -u
cd /home/z/my-project/the-source
export DATABASE_URL=$(grep '^DATABASE_URL=' .env | cut -d= -f2-)
A75=4cd932ba-0974-4bdf-8806-c25faecb0758
LOG=/tmp/render/recover.log
has_img() {
  env -u DATABASE_URL bun -e "
import { db } from './src/lib/db'
const a = await db.article.findUnique({ where: { id: '$A75' } })
console.log(/\!\[[^\]]*\]\(\/images\/articles\//.test(a.contentMd ?? '') ? 'IMG' : 'NOIMG')
await db.\$disconnect()
" 2>/dev/null | tail -1
}

echo "[recover $(date +%H:%M:%S)] bắt đầu vòng minh hoạ 75" >> $LOG
for i in $(seq 1 24); do
  state=$(has_img)
  if [ "$state" = "IMG" ]; then echo "[recover $(date +%H:%M:%S)] vòng $i: cover ĐÃ NHÚNG — qua pha fix-vi" >> $LOG; break; fi
  echo "[recover $(date +%H:%M:%S)] vòng $i: chưa có ảnh — chạy illustrator" >> $LOG
  bun scripts/illustrate-one.ts $A75 >> $LOG 2>&1
  state=$(has_img)
  if [ "$state" = "IMG" ]; then echo "[recover $(date +%H:%M:%S)] vòng $i: cover ĐÃ NHÚNG sau lượt này" >> $LOG; break; fi
  echo "[recover $(date +%H:%M:%S)] vòng $i thất bại — nghỉ 5'" >> $LOG
  sleep 300
done

state=$(has_img)
if [ "$state" != "IMG" ]; then echo "[recover $(date +%H:%M:%S)] ⚠ 24 vòng minh hoạ vẫn chưa xong — dừng" >> $LOG; exit 1; fi

# cover đã có → fix-vi (75 dịch lại kèm ảnh · 16 dịch mới · 15 bỏ qua vì đã đủ)
echo "[recover $(date +%H:%M:%S)] chạy fix-vi (75 + 16)" >> $LOG
for j in 1 2 3 4 5 6; do
  env -u DATABASE_URL bun scripts/tmp/fix-vi-75-15-16.ts >> $LOG 2>&1
  ok=$(env -u DATABASE_URL bun -e "
import { db } from './src/lib/db'
const a = await db.article.findUnique({ where: { id: '0e52acd8-8c9c-43de-92dd-d972a97db8da' } })
console.log((a.contentVi ?? '').length > 1000 ? 'VI-OK' : 'VI-NO')
await db.\$disconnect()
" 2>/dev/null | tail -1)
  if [ "$ok" = "VI-OK" ]; then echo "[recover $(date +%H:%M:%S)] fix-vi lượt $j: VI 16 ĐÃ ĐẦY — hoàn tất" >> $LOG; exit 0; fi
  echo "[recover $(date +%H:%M:%S)] fix-vi lượt $j chưa đủ — nghỉ 5'" >> $LOG
  sleep 300
done
echo "[recover $(date +%H:%M:%S)] ⚠ fix-vi 6 lượt chưa xong — dừng để TB xem log" >> $LOG
exit 1
