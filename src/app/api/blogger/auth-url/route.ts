// GET /api/blogger/auth-url — tạo URL consent Google (P4 live — BB 23.4)
// ?mode=web    : redirect_uri = {origin preview}/api/blogger/callback → Google tự hoàn tất sau consent
//                (origin do frontend truyền: encodeURIComponent(window.location.origin))
// ?mode=desktop: redirect_uri = http://localhost:3000/api/blogger/callback → TB copy mã code từ URL
// state chống CSRF: nonce + HMAC-SHA256 ký bằng session secret, lưu cookie httpOnly 10 phút
import { NextRequest } from "next/server"
import { createHmac, randomUUID } from "crypto"
import { cookies } from "next/headers"
import { guardApi } from "@/lib/auth"
import { config } from "@/lib/config"
import { buildAuthUrl, googleClientId, requestPublicOrigin } from "@/lib/blogger/oauth"
import type { BloggerAuthUrlResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

const DESKTOP_REDIRECT_URI = "http://localhost:3000/api/blogger/callback" // desktop client (BB 23.4)
const STATE_COOKIE = "ts_oauth_state"
const STATE_MAX_AGE = 600 // 10 phút — đủ cho 1 lượt consent

export async function GET(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const clientId = googleClientId()
  if (!clientId) {
    return Response.json({ error: "Chưa có GOOGLE_CLIENT_ID — nhập Client ID ở bước 5 trước" }, { status: 400 })
  }

  // Tính redirect_uri theo mode
  const mode = req.nextUrl.searchParams.get("mode") || "web"
  let redirectUri = DESKTOP_REDIRECT_URI
  if (mode !== "desktop") {
    // origin từ frontend (window.location.origin — chính xác nhất, đây là origin trình duyệt
    // thực sự đang chạy app); thiếu/không hợp lệ → suy từ headers sau proxy (BB 24.5 —
    // req.nextUrl.origin phía sau Caddy cho https://localhost:3000, sai redirect_uri)
    let origin = requestPublicOrigin(req)
    const rawOrigin = req.nextUrl.searchParams.get("origin")
    if (rawOrigin) {
      try {
        const u = new URL(rawOrigin)
        if (u.protocol === "http:" || u.protocol === "https:") origin = u.origin
      } catch {
        // origin không hợp lệ → giữ origin suy từ headers
      }
    }
    redirectUri = origin.replace(/\/+$/, "") + "/api/blogger/callback"
  }

  try {
    // state = nonce.sign — HMAC-SHA256 chống giả mạo
    const nonce = randomUUID()
    const sign = createHmac("sha256", config.sessionSecret).update(nonce).digest("base64url")
    const state = `${nonce}.${sign}`
    const jar = await cookies()
    jar.set(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: STATE_MAX_AGE })
    const payload: BloggerAuthUrlResponse = {
      url: buildAuthUrl({ clientId, redirectUri, state }),
      redirectUri,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
