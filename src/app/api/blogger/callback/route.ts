// GET /api/blogger/callback — Google redirect về sau consent (P4 live — BB 23.4, 24.6)
// KHÔNG guardApi — Google gọi trực tiếp; bảo mật bằng state store server-side
// (file store + RAM, TTL 2 GIỜ BB 25.2, dùng 1 lần, HMAC-signed) + cookie ts_oauth_state
// làm fallback. Cookie bị trình duyệt phân vùng theo ngữ cảnh (iframe preview ≠ popup
// top-level) nên KHÔNG được coi là lớp chính — state store mới quyết định (BB 24.6).
// Thành công → /?blogger=ok&email=... ; lỗi → /?blogger=error&reason=... (page.tsx đọc query hiển thị)
import { NextRequest, NextResponse } from "next/server"
import {
  consumeState,
  exchangeCode,
  getUserEmail,
  googleClientId,
  googleClientSecret,
  requestPublicOrigin,
} from "@/lib/blogger/oauth"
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
  // Origin: PUBLIC_APP_ORIGIN pin (BB 24.6) — chuỗi proxy nền tảng gửi Host = domain
  // nội bộ *.fcapp.run (TB không truy cập được), không dùng Host để suy origin được.
  const origin = requestPublicOrigin(req)
  const code = sp.get("code")
  const state = sp.get("state")
  const errCode = sp.get("error")
  const errDesc = sp.get("error_description")

  // Google trả lỗi consent (vd access_denied)
  if (errCode) {
    return redirectHome(`blogger=error&reason=${encodeURIComponent(errDesc || errCode)}`, origin)
  }

  // So khớp state chống CSRF — store server là chính (BB 24.6); cookie chỉ là
  // fallback cho consent đang bay khi server restart (store bị xoá sạch)
  const entry = consumeState(state)
  const cookieState = req.cookies.get(STATE_COOKIE)?.value
  const stateOk = !!entry || (!!state && !!cookieState && state === cookieState)
  if (!state || !stateOk) {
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
    // redirect_uri exchange phải trùng đúng URI mà Google vừa gửi code tới —
    // state store giữ nguyên vẹn giá trị đã cấp lúc tạo URL consent (BB 24.6)
    const redirectUri = entry?.redirectUri ?? origin + "/api/blogger/callback"
    const tokens = await exchangeCode({ code, clientId, clientSecret, redirectUri })
    if (tokens.refreshToken) {
      await upsertEnvVar("GOOGLE_REFRESH_TOKEN", tokens.refreshToken) // BB 3.11 — env sandbox, không log
    }
    const email = await getUserEmail(tokens.accessToken)
    if (email) {
      // BB 24.6 — TB yêu cầu thấy "đang dùng tài khoản nào": lưu email vào env,
      // /api/blogger/status trả về để badge "Đã kết nối — email" hiển thị sẵn
      await upsertEnvVar("GOOGLE_ACCOUNT_EMAIL", email)
    }
    const emailQ = email ? `&email=${encodeURIComponent(email)}` : ""
    return redirectHome(`blogger=ok${emailQ}`, origin, true)
  } catch (e) {
    return redirectHome(`blogger=error&reason=${encodeURIComponent((e as Error).message)}`, origin, true)
  }
}
