#!/usr/bin/env bash
# THE SOURCE — backup đẩy repo PRIVATE (kill-switch): snapshot ĐẦY ĐỦ worktree
# (gồm .env, .env.local, .env-guard-backup, db nội bộ, blueprint) lên
# github.com/vietnq130593-code/the-source-private — nhánh main.
#
# An toàn token: PAT lấy từ remote `origin` (không echo ra console, không nằm
# trong argv/ps) — git push xác thực qua GIT_ASKPASS + biến môi trường.
#
# Ghi chú: backup commit được tạo TRÊN ĐẦU main hiện tại (lịch sử code công khai
# giữ nguyên) rồi force-push thay main của private (snapshot mới thay snapshot
# cũ — nội dung mới ⊇ nội dung cũ). Chạy nhiều lần trong ngày đều an toàn.
#
# Chạy:  bash scripts/backup-to-private.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PRIV="https://github.com/vietnq130593-code/the-source-private.git"
TMP="$(mktemp -d /tmp/the-source-priv-XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

# token từ remote origin — không in ra
TOKEN="$(git remote get-url origin | sed -E 's#https://([^@]+)@.*#\1#')"
if [[ -z "$TOKEN" || "$TOKEN" == *"@"* || ! "$TOKEN" == *github* && ! "$TOKEN" == ghp_* && ! "$TOKEN" == github_pat_* ]]; then
  echo "✗ Không đọc được PAT từ remote origin (URL lạ)." >&2
  exit 1
fi

# clone trạng thái repo cục bộ hiện tại (main @ commit mới nhất)
git clone --quiet file://"$PWD" "$TMP/repo"
cd "$TMP/repo"

# snapshot worktree thật (đủ .env + file nội bộ bị .gitignore chặn)
rsync -a --delete \
  --exclude='.git' --exclude='node_modules' --exclude='.next' \
  --exclude='logs' --exclude='tool-results' --exclude='skills/tool-results' \
  --exclude='db/publish_out' --exclude='.oauth-states.json' \
  --exclude='dev.log' --exclude='server.log' --exclude='tsconfig.tsbuildinfo' \
  --exclude='next-env.d.ts' --exclude='.zscripts' --exclude='.claude' \
  --exclude='.z-ai-config' \
  "$OLDPWD"/ "$TMP/repo/"

# nạp mọi file chưa bị .gitignore…
git add -A
# …rồi ép thêm các file NHỘI BỘ cần cho khôi phục (bị .gitignore chặn khỏi public)
FORCE_FILES=(.env .env.local .env-guard-backup db/custom.db db/migration-backup.json upload/blueprint-the-source.md scripts/ts-env-restore.sh)
for f in "${FORCE_FILES[@]}"; do
  [[ -f "$f" ]] && git add -f "$f"
done

if git diff --cached --quiet; then
  echo "✓ Không có gì mới để backup (worktree không đổi kể từ backup trước)."
  exit 0
fi

STAMP="$(date '+%Y-%m-%d %H:%M')"
git -c user.name="the-source-ops" -c user.email="ops@the-source.local" \
  commit --quiet -m "backup: snapshot đầy đủ worktree + .env + db nội bộ (private backup ${STAMP})"
SHA="$(git rev-parse --short HEAD)"

# push qua GIT_ASKPASS — token không lộ argv/URL
ASKPASS="$TMP/askpass.sh"
printf '#!/bin/sh\necho "$TS_BACKUP_TOKEN"\n' > "$ASKPASS"
chmod +x "$ASKPASS"
export TS_BACKUP_TOKEN="$TOKEN" GIT_ASKPASS="$ASKPASS" GIT_ASKPASS_REQUIRE=force
if git push --quiet "$PRIV" HEAD:main --force 2>&1 | grep -vE '^(To |\\s*\\+|[0-9a-f]+\\.{2})'; then :; fi
unset TS_BACKUP_TOKEN GIT_ASKPASS GIT_ASKPASS_REQUIRE

echo "✓ Private backup đã cập nhật: main @ ${SHA} (${STAMP})"
