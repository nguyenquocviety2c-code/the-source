// Session cookie cho TB — thay Supabase Auth trong sandbox (đơn nhân sự, chỉ 1 TB)
import { createHmac, timingSafeEqual } from "crypto"
import { cookies } from "next/headers"
import { config } from "./config"

const COOKIE = "ts_session"
const MAX_AGE = 60 * 60 * 24 * 30 // 30 ngày

function sign(value: string): string {
  return createHmac("sha256", config.sessionSecret).update(value).digest("base64url")
}

export function makeSessionToken(): string {
  const payload = `tb.${Date.now()}`
  return `${payload}.${sign(payload)}`
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false
  const idx = token.lastIndexOf(".")
  if (idx < 0) return false
  const payload = token.slice(0, idx)
  const sig = token.slice(idx + 1)
  try {
    const expect = Buffer.from(sign(payload))
    const got = Buffer.from(sig)
    return expect.length === got.length && timingSafeEqual(expect, got)
  } catch {
    return false
  }
}

export async function isAuthed(): Promise<boolean> {
  const jar = await cookies()
  return verifySessionToken(jar.get(COOKIE)?.value)
}

export async function setSessionCookie() {
  const jar = await cookies()
  jar.set(COOKIE, makeSessionToken(), {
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

// Hệ số guard cho API — trả null nếu OK, hoặc Response 401
export async function guardApi(): Promise<Response | null> {
  if (await isAuthed()) return null
  return Response.json({ error: "unauthorized" }, { status: 401 })
}
