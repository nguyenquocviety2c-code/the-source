// THE SOURCE — Blogger / Google OAuth 2.0 core (P4 live — BB 23.4)
// Luồng: TB tạo Google Cloud project → bật Blogger API v3 → OAuth client → wizard trong Cài đặt
//  · Web app client  : redirect_uri = {origin preview}/api/blogger/callback — tự động hoàn tất
//  · Desktop client  : redirect_uri = http://localhost:3000/api/blogger/callback — TB copy mã từ URL sau consent
// Token lưu env sandbox (BB 3.11) — GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN
import { createHmac, randomUUID } from "crypto"
import type { NextRequest } from "next/server"
import { config } from "@/lib/config"
import type { BloggerBlogInfo } from "@/lib/types"

export const BLOGGER_SCOPE = "https://www.googleapis.com/auth/blogger"
export const OAUTH_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
export const OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"

export function googleClientId(): string | undefined {
  return process.env.GOOGLE_CLIENT_ID || undefined
}
export function googleClientSecret(): string | undefined {
  return process.env.GOOGLE_CLIENT_SECRET || undefined
}
export function googleRefreshToken(): string | undefined {
  return process.env.GOOGLE_REFRESH_TOKEN || undefined
}
export function bloggerBlogId(): string | null {
  return process.env.BLOGGER_BLOG_ID || null
}
export function bloggerBlogUrl(): string {
  return process.env.BLOGGER_BLOG_URL || "https://thesource-x.blogspot.com/"
}

export function hasOAuthClient(): boolean {
  return !!googleClientId() && !!googleClientSecret()
}
export function isConnected(): boolean {
  return hasOAuthClient() && !!googleRefreshToken()
}

// ── Origin thật sau proxy (BB 24.5) ──────────────────────────────────────
// Chuỗi proxy nền tảng (space-z.ai → FC nội bộ → Caddy) gửi Host = domain nội bộ
// *.fcapp.run → trang redirect sau consent trỏ vào domain TB KHÔNG truy cập
// được. PUBLIC_APP_ORIGIN cố định domain preview thật (BB 24.6) cho mọi luồng
// error/callback; env chưa cấu hình → suy từ headers như cũ.
export function requestPublicOrigin(req: NextRequest): string {
  const pinned = process.env.PUBLIC_APP_ORIGIN
  if (pinned) {
    try {
      const u = new URL(pinned)
      if (u.protocol === "https:") return u.origin
    } catch {
      // PUBLIC_APP_ORIGIN sai định dạng → rơi xuống suy từ headers
    }
  }
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
  const host = fwdHost || req.headers.get("host") || req.nextUrl.host
  const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
  const proto = fwdProto || req.nextUrl.protocol.replace(":", "")
  return `${proto}://${host}`
}

// ── OAuth state store server-side (BB 24.6) ──────────────────────────────
// Cookie ts_oauth_state bị trình duyệt phân vùng theo ngữ cảnh: cookie set
// trong iframe preview KHÔNG nhìn thấy được ở popup top-level sau consent →
// state_mismatch dù consent hợp lệ. Lưu state ở SERVER (RAM, TTL 10 phút,
// dùng đúng 1 lần) kèm redirect_uri đã cấp — đây là lớp xác thực chính;
// cookie chỉ còn là fallback khi server restart giữa chừng consent.
export type OAuthStateEntry = { redirectUri: string; expires: number }
const STATE_TTL_MS = 600_000
const stateStore = new Map<string, OAuthStateEntry>()

export function issueState(redirectUri: string): string {
  const nonce = randomUUID()
  const sign = createHmac("sha256", config.sessionSecret).update(nonce).digest("base64url")
  const state = `${nonce}.${sign}`
  const now = Date.now()
  for (const [k, v] of stateStore) if (v.expires < now) stateStore.delete(k) // prune hết hạn
  stateStore.set(state, { redirectUri, expires: now + STATE_TTL_MS })
  return state
}

export function consumeState(state: string | null): OAuthStateEntry | null {
  if (!state) return null
  const entry = stateStore.get(state) ?? null
  if (!entry) return null
  stateStore.delete(state) // dùng 1 lần — chặn replay
  return entry.expires < Date.now() ? null : entry
}

// ── URL consent ──────────────────────────────────────────────────────────
export function buildAuthUrl(opts: { clientId: string; redirectUri: string; state: string }): string {
  const p = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: BLOGGER_SCOPE,
    access_type: "offline", // lấy refresh token
    // select_account: LUÔN hiện bộ chọn tài khoản — chống Google tự âm thầm dùng session
    // đang đăng nhập trong trình duyệt (tài khoản session sai chủ blog → 403 không hiện
    // lựa chọn nào, TB không chẩn đoán được); consent: luôn xin refresh token mới
    prompt: "select_account consent",
    state: opts.state,
    include_granted_scopes: "true",
  })
  return `${OAUTH_AUTH_ENDPOINT}?${p.toString()}`
}

// ── Exchange & refresh ──────────────────────────────────────────────────
type TokenResponse = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

export async function exchangeCode(opts: {
  code: string
  clientId: string
  clientSecret: string
  redirectUri: string
}): Promise<{ accessToken: string; refreshToken?: string; expiresIn?: number }> {
  const res = await fetch(OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      redirect_uri: opts.redirectUri,
      grant_type: "authorization_code",
    }),
  })
  const json = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok || !json.access_token) {
    throw new Error(`Google token HTTP ${res.status}: ${json.error_description || json.error || "không rõ"}`)
  }
  return { accessToken: json.access_token, refreshToken: json.refresh_token, expiresIn: json.expires_in }
}

// Lấy access token mới bằng refresh token (đã nạp env)
export async function refreshAccessToken(): Promise<string> {
  const clientId = googleClientId()
  const clientSecret = googleClientSecret()
  const refreshToken = googleRefreshToken()
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN chưa cấu hình (BB 23.4)")
  }
  const res = await fetch(OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  })
  const json = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok || !json.access_token) {
    throw new Error(`Google refresh HTTP ${res.status}: ${json.error_description || json.error || "không rõ"}`)
  }
  return json.access_token
}

// ── Google / Blogger API calls ──────────────────────────────────────────
export async function getUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const json = (await res.json()) as { email?: string }
    return json.email ?? null
  } catch {
    return null
  }
}

type BloggerBlogRaw = {
  id?: string
  url?: string
  name?: string
  description?: string
  posts?: { totalItems?: number }
}

export async function listBlogs(accessToken: string): Promise<BloggerBlogInfo[]> {
  const res = await fetch("https://www.googleapis.com/blogger/v3/users/self/blogs", {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200)
    throw new Error(`Blogger users/self/blogs HTTP ${res.status}: ${body}`)
  }
  const json = (await res.json()) as { items?: BloggerBlogRaw[] }
  return (json.items ?? []).map((b) => ({
    id: b.id ?? "",
    url: b.url ?? "",
    name: b.name ?? "",
    description: b.description ?? null,
    postsCount: b.posts?.totalItems ?? null,
  }))
}

// Đăng bài live: POST .../blogs/{blogId}/posts/ (Blogger API v3)
export async function insertBloggerPost(opts: {
  accessToken: string
  blogId: string
  title: string
  html: string
  labels?: string[]
}): Promise<{ id?: string; url?: string }> {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${opts.blogId}/posts/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${opts.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "blogger#post",
      title: opts.title,
      content: opts.html,
      ...(opts.labels?.length ? { labels: opts.labels.slice(0, 10) } : {}),
    }),
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 250)
    throw new Error(`Blogger posts HTTP ${res.status}: ${body}`)
  }
  return (await res.json()) as { id?: string; url?: string }
}
