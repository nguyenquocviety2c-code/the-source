// Chế độ đơn nhân sự: app chỉ có 1 người dùng (chủ sở hữu) — đã bỏ màn đăng nhập.
// Giữ các hàm session để route /api/auth tương thích (cron/legacy gọi login vẫn ok).
import { cookies } from "next/headers"
import { guardTick } from "@/lib/env-guard"

const COOKIE = "ts_session"
const MAX_AGE = 60 * 60 * 24 * 30 // 30 ngày

export async function setSessionCookie() {
  const jar = await cookies()
  jar.set(COOKIE, "single-user", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  })
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
}

// Guard API — luôn cho qua (không còn cổng đăng nhập).
// BB 24.7: guardTick (throttle 15s) — env-guard runtime tự chữa .env/.env.local
// (đồng bộ token consent, khôi phục sau daemon revert) trước khi route chạy.
export async function guardApi(): Promise<Response | null> {
  guardTick()
  return null
}
