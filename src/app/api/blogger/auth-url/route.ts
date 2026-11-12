// GET /api/blogger/auth-url — tạo URL consent Google (P4 live — BB 23.4, 24.6)
// ?mode=web    : redirect_uri = {origin preview}/api/blogger/callback → Google tự hoàn tất sau consent
//                (origin do frontend truyền: encodeURIComponent(window.location.origin))
// ?mode=desktop: redirect_uri = http://localhost:3000/api/blogger/callback → TB copy mã code từ URL
// state chống CSRF (BB 24.6): nonce + HMAC-SHA256 ký bằng session secret, lưu SERVER
// (RAM, TTL 10 phút, dùng 1 lần) kèm đúng redirect_uri đã cấp — cookie bị trình
// duyệt phân vùng theo ngữ cảnh (iframe preview ≠ popup top-level) nên không tin
// cậy được; cookie vẫn set thêm làm fallback khi server restart giữa chừng consent.
import { NextRequest } from "next/server"
import { cookies } from "next/headers"
import { guardApi } from "@/lib/auth"
import { buildAuthUrl, googleClientId, issueState, requestPublicOrigin } from "@/lib/blogger/oauth"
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
    // origin: PUBLIC_APP_ORIGIN pin (BB 24.6) → origin frontend truyền → headers sau proxy.
    // BB 24.7 — pin ĐÃ ĐẶT thì KHÔNG cho origin client đè nữa: chỉ URI pin mới được
    // đăng ký với Google; mở app từ localhost/domain khác mà gửi origin đó sẽ ăn
    // redirect_uri_mismatch trên trang Google (đã gặp khi test trình duyệt nội bộ).
    let origin = requestPublicOrigin(req) // ưu tiên PUBLIC_APP_ORIGIN pin sẵn
    const rawOrigin = req.nextUrl.searchParams.get("origin")
    if (rawOrigin && !process.env.PUBLIC_APP_ORIGIN) {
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
    const state = issueState(redirectUri) // store server-side — lớp xác thực chính (BB 24.6)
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
