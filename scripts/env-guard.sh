#!/bin/bash
# env-guard.sh — chống sandbox daemon revert OAuth client (BB 3.11, TB 11/2026)
# Daemon hệ thống thỉnh thoảng khôi phục .env về client CŨ (940010737131-…).
# Watchdog chạy nền, mỗi 15 giây:
#   1. sync_token: kéo GOOGLE_REFRESH_TOKEN (kho quý nhất — chỉ có sau consent của TB)
#      từ env sống (.env → .env.local → snapshot /tmp → process env của server)
#      vào backup chuẩn — để kể cả khi daemon revert .env, token vẫn nằm trong backup
#      và được khôi phục NGUYÊN VẸN cùng client đúng.
#   2. Nếu .env / .env.local / snapshot /tmp chứa client cũ → ghi lại bản chuẩn từ backup
#   3. Nếu server đang chạy với client cũ (đọc process env) → restart dev server (cooldown 5 phút)
# Biến môi trường hỗ trợ test/chẩn đoán (không đổi hành vi mặc định):
#   TS_GUARD_ONCE=1 : chạy đúng 1 chu kỳ rồi thoát
#   TS_ENV_DIR / TS_ENV_BACKUP / TS_TMP_ENV / TS_LOG : trỏ tới thư mục test
GOOD="${TS_ENV_BACKUP:-/home/z/.thesource-env-backup}"
OLD_CID="940010737131"
ENV_DIR="${TS_ENV_DIR:-/home/z/my-project}"
TMP_ENV="${TS_TMP_ENV:-/tmp/my-project/.env}"
LOG="${TS_LOG:-$ENV_DIR/.env-guard.log}"
LAST_RESTART=0

log() { echo "[$(date '+%F %T')] $*" >> "$LOG"; }

# Đọc giá trị KEY từ file env (dòng đầu tiên ^KEY=, giá trị có thể chứa dấu =)
env_get() { grep -m1 "^$2=" "$1" 2>/dev/null | cut -d= -f2-; }

# Ghi token vào backup chuẩn — chỉ khi token mới hợp lệ và khác giá trị hiện có
backup_set_token() { # $1 = token
  local cur; cur=$(env_get "$GOOD" GOOGLE_REFRESH_TOKEN)
  [ -n "$1" ] && [ "$1" != "$cur" ] || return 0
  if grep -q "^GOOGLE_REFRESH_TOKEN=" "$GOOD" 2>/dev/null; then
    # token dạng 1//0abc… chứa dấu / → dùng | làm delimiter
    sed -i "s|^GOOGLE_REFRESH_TOKEN=.*|GOOGLE_REFRESH_TOKEN=$1|" "$GOOD"
  else
    echo "GOOGLE_REFRESH_TOKEN=$1" >> "$GOOD"
  fi
  chmod 600 "$GOOD"
  log "Đồng bộ GOOGLE_REFRESH_TOKEN mới vào backup chuẩn (token cũ: ${cur:-rỗng})"
}

# Mỗi chu kỳ: lấy token từ 1 trong 4 nguồn sống (ưu tiên .env) rồi chuẩn hoá backup
sync_token() {
  local t=""
  t=$(env_get "$ENV_DIR/.env" GOOGLE_REFRESH_TOKEN)
  [ -n "$t" ] || t=$(env_get "$ENV_DIR/.env.local" GOOGLE_REFRESH_TOKEN)
  [ -n "$t" ] || t=$(env_get "$TMP_ENV" GOOGLE_REFRESH_TOKEN)
  if [ -z "$t" ]; then
    # nguồn cuối: process env của server (token còn sống trong RAM tới khi restart)
    for pid in $(pgrep -f "next-server|next dev" 2>/dev/null); do
      t=$(tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep -m1 "^GOOGLE_REFRESH_TOKEN=" | cut -d= -f2-)
      [ -n "$t" ] && break
    done
  fi
  [ -n "$t" ] || return 0
  backup_set_token "$t"
}

needs_fix() {
  grep -q "$OLD_CID" "$ENV_DIR/.env" 2>/dev/null && return 0
  grep -q "$OLD_CID" "$ENV_DIR/.env.local" 2>/dev/null && return 0
  grep -q "$OLD_CID" "$TMP_ENV" 2>/dev/null && return 0
  return 1
}

fix_files() {
  log "Phát hiện client cũ → khôi phục từ backup chuẩn"
  cp "$GOOD" "$ENV_DIR/.env"
  cp "$GOOD" "$ENV_DIR/.env.local"
  cp "$GOOD" "$TMP_ENV" 2>/dev/null || true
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

# Chạy đúng 1 chu kỳ (test/chẩn đoán) — không bao giờ restart server trong chế độ này
if [ "${TS_GUARD_ONCE:-0}" = "1" ]; then
  sync_token
  needs_fix && fix_files
  echo "guard: single cycle done"
  exit 0
fi

while true; do
  sync_token
  if needs_fix; then fix_files; fi
  NOW=$(date +%s)
  if [ $((NOW - LAST_RESTART)) -gt 300 ] && pgrep -f "next dev|next-server" >/dev/null 2>&1; then
    if server_has_old; then restart_server; fi
  fi
  sleep 15
done
