#!/bin/bash
# Launcher — KHÔI PHỤC MÔI TRƯỜNG rồi boot app:
# 1) Container restore đã reset .env về template SQLite + xoá .env.local →
#    chạy script chuẩn của dự án gieo lại bộ biến sống còn (URL postgres Supabase,
#    NIM key, Blogger OAuth...) vào .env + .env-guard-backup
# 2) Xuất DATABASE_URL postgres cho bước db:push (Prisma CLI không có fallback
#    như lib/db.ts) rồi exec boot script chuẩn .zscripts/dev.sh
cd /home/z/my-project
bash scripts/ts-env-restore.sh
export DATABASE_URL=$(grep -E '^[[:space:]]*DATABASE_URL[[:space:]]*=[[:space:]]*(postgresql|postgres)://' .env | head -1 | cut -d= -f2- | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/^"//; s/"$//')
if [ -z "$DATABASE_URL" ]; then echo "[dev-boot] FATAL: không tìm thấy URL postgres sau restore" >&2; exit 1; fi
exec bash .zscripts/dev.sh
