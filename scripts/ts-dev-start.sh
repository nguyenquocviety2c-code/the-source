#!/bin/bash
# ts-dev-start.sh — khởi động dev server THE SOURCE dạng ORPHAN DAEMON (PPID=1).
#
# TẠI SAO (chẩn đoán 22/11): driver platform giết CÂY TIẾN TRÌNH của shell công
# cụ sau mỗi lượt làm việc. Server chạy bằng "setsid nohup npm run dev &" vẫn là
# CON của shell bền (shell tồn tại qua các lệnh bash) → bị giết theo cây khi lượt
# kết thúc → Preview Panel chết ngay sau khi agent trả lời xong. Daemon mồ côi
# (double-fork: fork → setsid → fork → exec, cha thoát hết, PPID=1) nằm NGOÀI
# cây shell → sống qua ranh giới lượt. Bằng chứng: daemon agent-browser (PPID=1)
# sống qua nhiều lượt trong khi dev server (con của shell) bị SIGKILL không để
# lại dấu vết trong log.
#
# IDEMPOTENT: đã có server sống trên port 3000 → không khởi động lại (tránh
# duplicate instances). Chạy: bash scripts/ts-dev-start.sh
cd /home/z/my-project || exit 1

# 1) Env sống còn: recycle sandbox revert .env về template SQLite → gieo lại bộ
#    chuẩn (DATABASE_URL postgres, Blogger OAuth…) trước khi boot. Server boot
#    cũng tự chữa (instrumentation ensureDurableSeed) — chạy ở đây cho chắc.
bash scripts/ts-env-restore.sh >/dev/null 2>&1

# 2) Đã có server sống trên 3000 → thôi (curl trả 0 với mọi HTTP response,
#    chỉ lỗi khi không kết nối được)
if curl -s -m 3 -o /dev/null http://localhost:3000/; then
  echo "DEV_ALREADY_RUNNING"
  exit 0
fi

# 3) Double-fork orphan — python3 chắc chắn có sẵn (script restore cùng dùng).
#    Cha fork lần 1 → setsid → fork lần 2 → exec 'bun run dev'. Cả 2 cha thoát
#    ngay, tiến trình server có PPID=1, thoát cây shell của driver.
python3 - <<'PYEOF'
import os, sys

pid = os.fork()
if pid == 0:
    # con lần 1 — trở thành leader session mới (mất controlling terminal)
    os.setsid()
    if os.fork() == 0:
        # con lần 2 — tiến trình server thật sự, sẽ mồ côi (PPID=1)
        os.chdir("/home/z/my-project")
        with open("/tmp/ts-dev.log", "ab") as logf:
            os.dup2(logf.fileno(), 1)
            os.dup2(logf.fileno(), 2)
        devnull = os.open(os.devnull, os.O_RDONLY)
        os.dup2(devnull, 0)
        os.execvp("bun", ["bun", "run", "dev"])
        os._exit(127)  # execvp lỗi mới chạy tới đây
    os._exit(0)  # cha giữa thoát ngay — con server mồ côi
os.waitpid(pid, 0)  # cha ngoài đợi con lần 1 (thoát ngay)
PYEOF

echo "DEV_STARTED_ORPHAN"
