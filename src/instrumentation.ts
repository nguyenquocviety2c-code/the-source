// THE SOURCE — instrumentation (BB 24.7)
// Next.js gọi register() MỘT LẦN lúc process server khởi động — nơi duy nhất
// chạy mã nền lâu dài trong dev server (process do platform giữ sống; watchdog
// bash nền bị platform giết giữa các phiên làm việc). Khởi động env-guard
// runtime: mỗi 15 giây đồng bộ + bảo vệ token consent trong .env/.env.local.
// Server ĐANG CHẠY chưa nạp file này (instrumentation chỉ nạp lúc boot) —
// guardTick() trong guardApi() (mọi API route) lo phần đó, không cần restart.
// File thử: sửa .env rỗng token rồi mở trang / (poll /api/overview) — token
// phải tự về sau 1 request, xem .env-guard.log.
// FIX rà soát 11/2026: gọi thêm fixProcessDatabaseUrl() — shell platform export
// sẵn DATABASE_URL SQLite (thắng .env khi Next nạp env) → ghi đè từ .env tại boot.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { startEnvGuard, fixProcessDatabaseUrl } = await import("@/lib/env-guard")
  fixProcessDatabaseUrl()
  startEnvGuard()
}
