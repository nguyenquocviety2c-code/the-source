#!/bin/bash
# env-guard.sh v4 — chống sandbox daemon revert OAuth client + bảo vệ token consent (BB 3.11, TB 11/2026, BB 24.7)
# QUAN TRỌNG: bản chạy nền phải nằm NGOÀI repo (vd /home/z/.thesource-env-guard.sh —
# cp từ file này rồi chạy): git checkout đổi nội dung file script đang chạy làm bash
# chết giữa chừng. File này trong repo chỉ là nguồn gốc, không chạy trực tiếp.
# Daemon hệ thống thỉnh thoảng khôi phục .env về client CŨ (940010737131-…) hoặc
# làm mất token consent. Watchdog chạy nền, mỗi 15 giây:
#   1. sync_vars: kéo các biến "sống" do app ghi động (upsertEnvVar) — token consent,
#      email tài khoản đang dùng, blog đích, dry-run — từ env sống vào backup chuẩn
#      + /tmp env (nguồn snapshot daemon). Không sync thì daemon revert sẽ làm MẤT token.
#   2. protect_consent (BB 24.7): vòng bảo vệ token + email consent —
#      a) CÓ sentinel /tmp/ts-blogger-disconnected → TB gỡ kết nối CHỦ ĐÍCH —
#         dọn token + email khỏi env sống/backup//tmp (không "hồi sinh").
#      b) File sống mất token, KHÔNG sentinel → daemon đã revert — khôi phục
#         token quý từ backup chuẩn vào .env/.env.local + /tmp.
#      Sentinel do route disconnect ghi, upsertEnvVar xoá khi consent mới — xem
#      src/lib/env-file.ts (DISCONNECT_SENTINEL).
#   3. Nếu .env / .env.local / snapshot /tmp chứa client cũ → ghi lại bản chuẩn từ backup
#   4. Nếu server đang chạy với client cũ (đọc process env) → restart dev server (cooldown 5 phút)
# Biến môi trường hỗ trợ test/chẩn đoán (không đổi hành vi mặc định):
#   TS_GUARD_ONCE=1 : chạy đúng 1 chu kỳ rồi thoát
#   TS_ENV_DIR / TS_ENV_BACKUP / TS_TMP_ENV / TS_LOG / TS_SENTINEL : trỏ tới thư mục test
GOOD="${TS_ENV_BACKUP:-/home/z/.thesource-env-backup}"
OLD_CID="940010737131"
ENV_DIR="${TS_ENV_DIR:-/home/z/my-project}"
TMP_ENV="${TS_TMP_ENV:-/tmp/my-project/.env}"
SENTINEL="${TS_SENTINEL:-/tmp/ts-blogger-disconnected}"
LOG="${TS_LOG:-$ENV_DIR/.env-guard.log}"
LAST_RESTART=0

# Các biến app ghi động — BLOGGER_BLOG_ID/BLOG_URL/PUBLISH_DRY_RUN sync từ mọi nguồn sống
# (kể cả /tmp + process env). Riêng GOOGLE_REFRESH_TOKEN/GOOGLE_ACCOUNT_EMAIL do
# protect_consent xử lý riêng: chỉ tin 2 file sống — token cũ trong /tmp hay RAM
# server không được phép "hồi sinh" sau khi TB gỡ kết nối (BB 24.7).
# KHÔNG bao gồm GOOGLE_CLIENT_ID/SECRET: nếu live env đang tạm bị revert về client cũ,
# sync sẽ ghi client cũ vào backup → backup bị đầu độc, needs_fix xoay vòng vĩnh viễn.
VOLATILE_KEYS="BLOGGER_BLOG_ID BLOGGER_BLOG_URL PUBLISH_DRY_RUN"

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

# Upsert KEY=VALUE vào file env sống (giữ chmod 600)
set_live_var() { # $1 = file, $2 = key, $3 = value
  if grep -q "^$2=" "$1" 2>/dev/null; then
    sed -i "s|^$2=.*|$2=$3|" "$1"
  else
    echo "$2=$3" >> "$1"
  fi
  chmod 600 "$1" 2>/dev/null || true
}

# Upsert KEY=VALUE vào /tmp env (nguồn snapshot của daemon)
tmp_set_var() { # $1 = key, $2 = value
  [ -f "$TMP_ENV" ] || return 0
  set_live_var "$TMP_ENV" "$1" "$2"
}

# Marker rỗng KEY= trong /tmp env = đã xoá có chủ đích
tmp_clear_var() { # $1 = key
  [ -f "$TMP_ENV" ] || return 0
  grep -q "^$1=" "$TMP_ENV" 2>/dev/null && sed -i "s|^$1=.*|$1=|" "$TMP_ENV"
}

# Mỗi chu kỳ: đồng bộ toàn bộ biến sống vào backup chuẩn + /tmp env
sync_vars() {
  local key v
  for key in $VOLATILE_KEYS; do
    v=$(live_value "$key")
    if [ -n "$v" ]; then
      backup_set_var "$key" "$v"
      tmp_set_var "$key" "$v"
    fi
  done
}

# BB 24.7 — vòng bảo vệ token + email consent. Chỉ tin 2 FILE SỐNG (.env, .env.local)
# — app luôn mirror ghi cả 2 qua upsertEnvVar/removeEnvVar. Thứ tự ưu tiên:
#   1. Sentinel disconnect tồn tại → ý định gỡ kết nối của TB thắng MỌI nguồn
#      khác (kể cả token daemon vừa revert lại vào file sống) — dọn sạch luôn.
#   2. File sống có giá trị → đồng bộ lên backup + /tmp.
#   3. File sống mất giá trị + không sentinel → daemon revert → khôi phục từ backup
#      (token quý chỉ có sau consent của TB, không thể tự tạo lại).
protect_consent() {
  local key live backup
  for key in GOOGLE_REFRESH_TOKEN GOOGLE_ACCOUNT_EMAIL; do
    live=$(env_get "$ENV_DIR/.env" "$key")
    [ -n "$live" ] || live=$(env_get "$ENV_DIR/.env.local" "$key")
    backup=$(env_get "$GOOD" "$key")
    if [ -f "$SENTINEL" ]; then
      # Sentinel disconnect > mọi nguồn khác — token cũ không hồi sinh
      if [ -n "$live" ]; then
        sed -i "s|^$key=.*|$key=|" "$ENV_DIR/.env" 2>/dev/null
        sed -i "s|^$key=.*|$key=|" "$ENV_DIR/.env.local" 2>/dev/null
        chmod 600 "$ENV_DIR/.env" "$ENV_DIR/.env.local" 2>/dev/null
        log "Sentinel disconnect — dọn $key cũ khỏi env sống (daemon revert?)"
      fi
      if [ -n "$backup" ]; then
        sed -i "s|^$key=.*|$key=|" "$GOOD"
        log "Sentinel disconnect — dọn $key khỏi backup chuẩn"
      fi
      tmp_clear_var "$key"
      continue
    fi
    if [ -n "$live" ]; then
      backup_set_var "$key" "$live"
      tmp_set_var "$key" "$live"
      continue
    fi
    if [ -n "$backup" ]; then
      # không sentinel mà token mất → daemon revert — khôi phục từ backup chuẩn
      set_live_var "$ENV_DIR/.env" "$key" "$backup"
      set_live_var "$ENV_DIR/.env.local" "$key" "$backup"
      tmp_set_var "$key" "$backup"
      log "$key mất khỏi env sống, không có sentinel → khôi phục từ backup chuẩn"
    fi
  done
}

# FIX 24/11 — bảo vệ NIM_API_KEY (provider embed "nim"): mất key sau daemon revert
# → embedTexts() im lặng sink về local-hash → query sai THẾ HỆ vector với kho NIM
# (sự cố 23/11: dense golden sụp 69.3% → 1.3%). Live có → gieo backup chuẩn;
# live mất + backup có → khôi phục. Parity với protectNimKey() bản TS (chạy thật).
protect_nim_key() {
  local live backup
  live=$(env_get "$ENV_DIR/.env" "NIM_API_KEY")
  [ -n "$live" ] || live=$(env_get "$ENV_DIR/.env.local" "NIM_API_KEY")
  if [ -n "$live" ]; then
    backup_set_var "NIM_API_KEY" "$live"
    return 0
  fi
  backup=$(env_get "$GOOD" "NIM_API_KEY")
  if [ -n "$backup" ]; then
    set_live_var "$ENV_DIR/.env" "NIM_API_KEY" "$backup"
    set_live_var "$ENV_DIR/.env.local" "NIM_API_KEY" "$backup"
    log "NIM_API_KEY mất khỏi env sống → khôi phục từ backup chuẩn"
  fi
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
  protect_consent
  protect_nim_key
  needs_fix && fix_files
  echo "guard: single cycle done"
  exit 0
fi

while true; do
  sync_vars
  protect_consent
  protect_nim_key
  if needs_fix; then fix_files; fi
  NOW=$(date +%s)
  if [ $((NOW - LAST_RESTART)) -gt 300 ] && pgrep -f "next dev|next-server" >/dev/null 2>&1; then
    if server_has_old; then restart_server; fi
  fi
  sleep 15
done
