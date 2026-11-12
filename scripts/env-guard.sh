#!/bin/bash
# env-guard.sh — chống sandbox daemon revert OAuth client (BB 3.11, TB 11/2026)
# Daemon hệ thống thỉnh thoảng khôi phục .env về client CŨ (940010737131-…).
# Watchdog chạy nền, mỗi 15 giây:
#   1. sync_vars: kéo các biến "sống" do app ghi động (upsertEnvVar) — token consent,
#      email tài khoản đang dùng, blog đích, dry-run — từ env sống vào backup chuẩn.
#      Không có sync thì khi daemon revert, fix_files đè backup lên live làm MẤT các
#      biến này (token quý chỉ có sau consent của TB — không thể tự tạo lại).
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

# Các biến app ghi động sau khi backup được tạo — backup phải cập nhật kịp trước mọi revert.
# KHÔNG bao gồm GOOGLE_CLIENT_ID/SECRET: nếu live env đang tạm bị revert về client cũ,
# sync sẽ ghi client cũ vào backup → backup bị đầu độc, needs_fix xoay vòng vĩnh viễn.
# Client do người cấu hình quản — backup chính là nguồn sự thật của client.
VOLATILE_KEYS="GOOGLE_REFRESH_TOKEN GOOGLE_ACCOUNT_EMAIL BLOGGER_BLOG_ID BLOGGER_BLOG_URL PUBLISH_DRY_RUN"

log() { echo "[$(date '+%F %T')] $*" >> "$LOG"; }

# Đọc giá trị KEY từ file env (dòng đầu tiên ^KEY=, giá trị có thể chứa dấu =)
env_get() { grep -m1 "^$2=" "$1" 2>/dev/null | cut -d= -f2-; }

# Đọc giá trị KEY từ 1 trong 4 nguồn sống: .env → .env.local → /tmp → process env server
live_value() { # $1 = key
  local v=""
  v=$(env_get "$ENV_DIR/.env" "$1")
  [ -n "$v" ] || v=$(env_get "$ENV_DIR/.env.local" "$1")
  [ -n "$v" ] || v=$(env_get "$TMP_ENV" "$1")
  if [ -z "$v" ]; then
    # nguồn cuối: process env của server (giá trị còn sống trong RAM tới khi restart)
    for pid in $(pgrep -f "next-server|next dev" 2>/dev/null); do
      v=$(tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep -m1 "^$1=" | cut -d= -f2-)
      [ -n "$v" ] && break
    done
  fi
  printf '%s' "$v"
}

# Ghi KEY=VALUE vào backup chuẩn — chỉ khi giá trị mới hợp lệ và khác giá trị hiện có.
# Giá trị dạng URL/token chứa "/" → delimiter "|". Log KHÔNG ghi giá trị (bí mật).
backup_set_var() { # $1 = key, $2 = value
  local cur; cur=$(env_get "$GOOD" "$1")
  [ -n "$2" ] && [ "$2" != "$cur" ] || return 0
  if grep -q "^$1=" "$GOOD" 2>/dev/null; then
    sed -i "s|^$1=.*|$1=$2|" "$GOOD"
  else
    echo "$1=$2" >> "$GOOD"
  fi
  chmod 600 "$GOOD"
  log "Đồng bộ $1 mới vào backup chuẩn (đã đổi từ giá trị cũ)"
}

# Mỗi chu kỳ: đồng bộ toàn bộ biến sống vào backup chuẩn
sync_vars() {
  local key v
  for key in $VOLATILE_KEYS; do
    v=$(live_value "$key")
    [ -n "$v" ] && backup_set_var "$key" "$v"
  done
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
  sync_vars
  needs_fix && fix_files
  echo "guard: single cycle done"
  exit 0
fi

while true; do
  sync_vars
  if needs_fix; then fix_files; fi
  NOW=$(date +%s)
  if [ $((NOW - LAST_RESTART)) -gt 300 ] && pgrep -f "next dev|next-server" >/dev/null 2>&1; then
    if server_has_old; then restart_server; fi
  fi
  sleep 15
done
