// Xác thực đơn nhân sự (AUDIT 08/12 — C-01): 1 người dùng duy nhất (TB) đăng nhập
// bằng mật khẩu env TB_PASSWORD → cookie phiên `ts_session` ký HMAC bằng
// SESSION_SECRET. Toàn bộ /api/* (trừ /api/auth/login, /api/auth/session, logout)
// đi qua guardApi(): không có phiên hợp lệ → 401.
// Cron/script giữ nguyên giao thức cũ: POST /api/auth/login {"password":…} lấy
// cookie → đèo cookie ở các lệnh gọi sau (docs/CRON-JOBS-BACKUP.md đã chạy đúng nhịp này).
import { cookies } from "next/headers"
import { createHmac, timingSafeEqual } from "crypto"
import { guardTick } from "@/lib/env-guard"
import { config } from "@/lib/config"

const COOKIE = "ts_session"
const MAX_AGE = 60 * 60 * 24 * 30 // 30 ngày
const FUTURE_SKEW = 5 * 60_000 // dung sai clock ~5 phút

function sign(ts: number): string {
  return createHmac("sha256", config.sessionSecret).update(`ts-session:${ts}`).digest("hex")
}

function sessionValue(): string {
  const ts = Date.now()
  return `${ts}.${sign(ts)}`
}

function verifySession(value: string | undefined): boolean {
  if (!value) return false
  const dot = value.indexOf(".")
  if (dot <= 0) return false
  const ts = Number(value.slice(0, dot))
  const mac = value.slice(dot + 1)
  if (!Number.isFinite(ts) || ts <= 0) return false
  const now = Date.now()
  if (ts > now + FUTURE_SKEW) return false // mốc tương lai — cookie dàn xếp
  if (now - ts > MAX_AGE * 1000 + FUTURE_SKEW) return false // hết hạn 30 ngày
  const expected = Buffer.from(sign(ts), "utf8")
  const given = Buffer.from(mac, "utf8")
  if (expected.length !== given.length) return false
  return timingSafeEqual(expected, given)
}

export async function setSessionCookie() {
  const jar = await cookies()
  jar.set(COOKIE, sessionValue(), {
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

// Guard API — kiểm phiên HMAC trước khi route chạy.
// BB 24.7: guardTick (throttle 15s) — env-guard runtime tự chữa .env/.env.local
// (đồng bộ token consent, khôi phục sau daemon revert) trước khi route chạy.
// AUDIT 08/12 (C-01): fail-closed — thiếu SESSION_SECRET trong env cũng coi như
// chưa đăng nhập (401), không bao giờ mở cổng.
export async function guardApi(): Promise<Response | null> {
  guardTick()
  let jar: Awaited<ReturnType<typeof cookies>>
  try {
    jar = await cookies()
  } catch {
    return unauthorized()
  }
  let valid = false
  try {
    valid = verifySession(jar.get(COOKIE)?.value)
  } catch {
    valid = false // SESSION_SECRET chưa cấu hình — fail closed
  }
  return valid ? null : unauthorized()
}

function unauthorized(): Response {
  return Response.json(
    { error: "Chưa đăng nhập — POST /api/auth/login với mật khẩu TB" },
    { status: 401 },
  )
}
