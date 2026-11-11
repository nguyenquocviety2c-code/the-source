#!/bin/bash
# env-guard.sh — chống sandbox daemon revert OAuth client (BB 3.11, TB 11/2026)
# Daemon hệ thống thỉnh thoảng khôi phục .env về client CŨ (940010737131-…).
# Watchdog chạy nền, mỗi 15 giây:
#   1. Nếu .env / .env.local / snapshot /tmp chứa client cũ → ghi lại bản chuẩn từ backup
#   2. Nếu server đang chạy với client cũ (đọc process env) → restart dev server (cooldown 5 phút)
GOOD=/home/z/.thesource-env-backup
OLD_CID="940010737131"
ENV_DIR=/home/z/my-project
LOG=$ENV_DIR/.env-guard.log
LAST_RESTART=0

log() { echo "[$(date '+%F %T')] $*" >> "$LOG"; }

needs_fix() {
  grep -q "$OLD_CID" "$ENV_DIR/.env" 2>/dev/null && return 0
  grep -q "$OLD_CID" "$ENV_DIR/.env.local" 2>/dev/null && return 0
  grep -q "$OLD_CID" /tmp/my-project/.env 2>/dev/null && return 0
  return 1
}

fix_files() {
  log "Phát hiện client cũ → khôi phục từ backup chuẩn"
  cp "$GOOD" "$ENV_DIR/.env"
  cp "$GOOD" "$ENV_DIR/.env.local"
  cp "$GOOD" /tmp/my-project/.env 2>/dev/null || true
  chmod 600 "$ENV_DIR/.env" "$ENV_DIR/.env.local"
}

server_has_old() {
  for pid in $(pgrep -f "next-server|next dev" 2>/dev/null); do
    if tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep -q "^GOOGLE_CLIENT_ID=.*$OLD_CID"; then
      return 0
    fi
  done
  return 1
}

restart_server() {
  log "Server đang chạy client cũ → restart dev server"
  cd "$ENV_DIR" || return 1
  pkill -f "bun run dev" 2>/dev/null
  pkill -f "next dev" 2>/dev/null
  pkill -f "next-server" 2>/dev/null
  sleep 3
  ( set -a; source "$ENV_DIR/.env"; set +a; nohup bun run dev > "$ENV_DIR/dev.log" 2>&1 & )
  LAST_RESTART=$(date +%s)
  log "Đã phát lệnh restart dev server"
}

while true; do
  if needs_fix; then fix_files; fi
  NOW=$(date +%s)
  if [ $((NOW - LAST_RESTART)) -gt 300 ] && pgrep -f "next dev|next-server" >/dev/null 2>&1; then
    if server_has_old; then restart_server; fi
  fi
  sleep 15
done
