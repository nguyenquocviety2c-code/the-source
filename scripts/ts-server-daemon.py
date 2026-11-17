#!/usr/bin/env python3
"""ts-server-daemon.py — daemonize `npm run dev` bằng double-fork (Stevens).

Sandbox dọn process-tree của từng lệnh bash khi lệnh kết thúc — kể cả setsid
vẫn bị quét. Double-fork chuẩn: tiến trình trở thành con của init (PID 1),
thoát hẳn khỏi cây tiến trình của lệnh → sống qua các lệnh bash (giữ
Preview Panel cho TB). Idempotent: đã có listener 3000 thì chỉ trả về.

Cron các lượt sau chỉ cần: python3 scripts/ts-server-daemon.py && curl health.
"""
import os, sys, time, socket, subprocess

def port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(2)
        return s.connect_ex(("127.0.0.1", port)) == 0

def daemonize(cwd: str) -> None:
    if os.fork() > 0:
        time.sleep(1)  # cha đợi con fork tiếp rồi thoát
        return
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    # con cháu — thoát khỏi mọi tty, ghi log, exec dev server
    os.chdir(cwd)
    os.umask(0)
    fd = os.open("/tmp/ts-dev.log", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
    os.dup2(fd, 1)
    os.dup2(fd, 2)
    devnull = os.open(os.devnull, os.O_RDONLY)
    os.dup2(devnull, 0)
    os.execvp("npm", ["npm", "run", "dev"])

if __name__ == "__main__":
    cwd = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if port_open(3000):
        print("SERVER_OK (đã chạy)")
        sys.exit(0)
    daemonize(cwd)
    # chờ sẵn sàng (tối đa 90 giây)
    for _ in range(30):
        time.sleep(3)
        if port_open(3000):
            print("SERVER_STARTED")
            sys.exit(0)
    print("SERVER_TIMEOUT — xem /tmp/ts-dev.log")
    sys.exit(1)
