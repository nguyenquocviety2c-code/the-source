// PM2 ecosystem — THE SOURCE
// Chạy standalone server (Next.js 16 production) và tự khởi động lại khi crash.
// Không nạp DATABASE_URL trong env ở đây — server đọc .env (đã được next build
// copy vào .next/standalone/) và env-guard tự chữa protocol sai lúc boot.
module.exports = {
  apps: [
    {
      name: "the-source",
      script: ".next/standalone/server.js",
      cwd: "/home/z/my-project/the-source",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      restart_delay: 3000,
      max_restarts: 50,
      min_uptime: "15s",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "0.0.0.0",
      },
      out_file: "/home/z/my-project/the-source/logs/pm2-out.log",
      error_file: "/home/z/my-project/the-source/logs/pm2-error.log",
      merge_logs: true,
      time: true,
    },
  ],
}
