// GET /api/blogger/callback — Google redirect về sau consent (P4 live — BB 23.4)
// KHÔNG guardApi — Google gọi trực tiếp; bảo mật bằng cookie ts_oauth_state (httpOnly + HMAC, dùng 1 lần)
// Thành công → /?blogger=ok&email=... ; lỗi → /?blogger=error&reason=... (page.tsx đọc query hiển thị)
import { NextRequest, NextResponse } from "next/server"
import { exchangeCode, getUserEmail, googleClientId, googleClientSecret, requestPublicOrigin } from "@/lib/blogger/oauth"
import { upsertEnvVar } from "@/lib/env-file"

export const dynamic = "force-dynamic"

const STATE_COOKIE = "ts_oauth_state"

// Redirect 303 về trang chủ kèm query; clearState → xoá cookie state ngay trên response
// (set-cookie ghi trực tiếp vào response — chắc chắn tới trình duyệt dù redirect)
function redirectHome(query: string, origin: string, clearState = false): NextResponse {
  const res = new NextResponse(null, {
    status: 303,
    headers: { Location: new URL(`/?${query}`, origin).toString() },
  })
  if (clearState) {
    res.cookies.set(STATE_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
  }
  return res
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  // Origin thật sau proxy (BB 24.5): req.nextUrl.origin cho https://localhost:3000 phía sau
  // Caddy → sai cả Location redirect lẫn redirect_uri khi exchange token (Google yêu cầu
  // redirect_uri exchange trùng đúng URI đã nhận code). Headers: Host = preview, Proto = https.
  const origin = requestPublicOrigin(req)
  const code = sp.get("code")
  const state = sp.get("state")
  const errCode = sp.get("error")
  const errDesc = sp.get("error_description")

  // Google trả lỗi consent (vd access_denied)
  if (errCode) {
    return redirectHome(`blogger=error&reason=${encodeURIComponent(errDesc || errCode)}`, origin)
  }

  // So khớp state chống CSRF
  const cookieState = req.cookies.get(STATE_COOKIE)?.value
  if (!state || !cookieState || state !== cookieState) {
    return redirectHome("blogger=error&reason=state_mismatch", origin)
  }

  if (!code) {
    return redirectHome("blogger=error&reason=missing_code", origin, true)
  }

  try {
    const clientId = googleClientId()
    const clientSecret = googleClientSecret()
    if (!clientId || !clientSecret) {
      return redirectHome(
        `blogger=error&reason=${encodeURIComponent("Thiếu GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET")}`,
        origin,
        true
      )
    }
    // redirect_uri exchange phải trùng đúng URI mà Google vừa gửi code tới
    const redirectUri = origin + "/api/blogger/callback"
    const tokens = await exchangeCode({ code, clientId, clientSecret, redirectUri })
    if (tokens.refreshToken) {
      await upsertEnvVar("GOOGLE_REFRESH_TOKEN", tokens.refreshToken) // BB 3.11 — env sandbox, không log
    }
    const email = await getUserEmail(tokens.accessToken)
    const emailQ = email ? `&email=${encodeURIComponent(email)}` : ""
    return redirectHome(`blogger=ok${emailQ}`, origin, true)
  } catch (e) {
    return redirectHome(`blogger=error&reason=${encodeURIComponent((e as Error).message)}`, origin, true)
  }
}
