// THE SOURCE — Blogger / Google OAuth 2.0 core (P4 live — BB 23.4)
// Luồng: TB tạo Google Cloud project → bật Blogger API v3 → OAuth client → wizard trong Cài đặt
//  · Web app client  : redirect_uri = {origin preview}/api/blogger/callback — tự động hoàn tất
//  · Desktop client  : redirect_uri = http://localhost:3000/api/blogger/callback — TB copy mã từ URL sau consent
// Token lưu env sandbox (BB 3.11) — GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN
import { createHmac, randomUUID } from "crypto"
import { readFileSync, writeFileSync } from "fs"
import path from "path"
import type { NextRequest } from "next/server"
import { config } from "@/lib/config"
import { envVar } from "@/lib/env-file"
import type { BloggerBlogInfo } from "@/lib/types"

export const BLOGGER_SCOPE = "https://www.googleapis.com/auth/blogger"
export const OAUTH_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
export const OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"

// BB 24.7 — đọc qua envVar (file-first): Next.js dev không đè key đã nạp lúc boot
// nên token consent mới không hiện qua process.env — .env/.env.local mới là nguồn sự thật
export function googleClientId(): string | undefined {
  return envVar("GOOGLE_CLIENT_ID")
}
export function googleClientSecret(): string | undefined {
  return envVar("GOOGLE_CLIENT_SECRET")
}
export function googleRefreshToken(): string | undefined {
  return envVar("GOOGLE_REFRESH_TOKEN")
}
export function bloggerBlogId(): string | null {
  return envVar("BLOGGER_BLOG_ID") ?? null
}
export function bloggerBlogUrl(): string {
  return envVar("BLOGGER_BLOG_URL") || "https://thesource-x.blogspot.com/"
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

// ── OAuth state store server-side (BB 24.6, 25.1) ────────────────────────
// Cookie ts_oauth_state bị trình duyệt phân vùng theo ngữ cảnh: cookie set
// trong iframe preview KHÔNG nhìn thấy được ở popup top-level sau consent →
// state_mismatch dù consent hợp lệ. State lưu ở SERVER, dùng đúng 1 lần, kèm
// redirect_uri đã cấp — lớp xác thực chính; cookie chỉ còn là fallback khi
// file store không đọc/ghi được.
// BB 25.2 — TTL 2 GIỜ (từ 10 phút): TB ở màn hình consent Google (đăng nhập,
// chọn tài khoản, xác minh 2 bước, cảnh báo "app chưa xác minh") quá 10 phút
// → Google redirect về với state ĐÃ HẾT HẠN → state_mismatch dù TB đã bấm
// "Đồng ý" (mất code consent 12/11 18:14). State có HMAC + one-time-use nên
// kéo dài TTL không giảm an toàn; 2 giờ đủ cho mọi luồng consent chậm nhất.
export type OAuthStateEntry = { redirectUri: string; expires: number }
const STATE_TTL_MS = 7_200_000
// BB 25.1 — store TRÊN FILE (.oauth-states.json, gitignored): dev server
// Turbopack re-instantiate module khi code đổi → Map RAM bị wipe ngay giữa lúc
// TB đang consent (đã xảy ra 12/11: state_mismatch dù mọi thứ đúng). File sống
// qua restart/HMR nên consent đang bay không vỡ; RAM map là lớp nóng khỏi đọc đĩa.
const STATE_FILE = path.join(process.cwd(), ".oauth-states.json")
const stateStore = new Map<string, OAuthStateEntry>()
let stateLoaded = false

function loadStateFile(): void {
  try {
    const raw = JSON.parse(readFileSync(STATE_FILE, "utf-8")) as [string, OAuthStateEntry][]
    const now = Date.now()
    for (const [k, v] of raw) {
      if (v.expires >= now) stateStore.set(k, v) // bỏ entry hết hạn khi nạp
    }
  } catch {
    // file chưa tồn tại / JSON hỏng — store rỗng, không sao
  }
}

function saveStateFile(): void {
  try {
    writeFileSync(STATE_FILE, JSON.stringify([...stateStore.entries()]), "utf-8")
  } catch {
    // sandbox chặn ghi — store RAM vẫn dùng được trong đời process này
  }
}

function ensureLoaded(): void {
  if (!stateLoaded) {
    stateLoaded = true
    loadStateFile()
  }
}

function verifyStateHmac(state: string): boolean {
  const [nonce, sign] = state.split(".")
  if (!nonce || !sign) return false
  const expect = createHmac("sha256", config.sessionSecret).update(nonce).digest("base64url")
  return expect === sign
}

export function issueState(redirectUri: string): string {
  ensureLoaded()
  const nonce = randomUUID()
  const sign = createHmac("sha256", config.sessionSecret).update(nonce).digest("base64url")
  const state = `${nonce}.${sign}`
  const now = Date.now()
  for (const [k, v] of stateStore) if (v.expires < now) stateStore.delete(k) // prune hết hạn
  stateStore.set(state, { redirectUri, expires: now + STATE_TTL_MS })
  saveStateFile()
  return state
}

export function consumeState(state: string | null): OAuthStateEntry | null {
  ensureLoaded()
  if (!state || !verifyStateHmac(state)) return null // chống state giả / tinker file
  const entry = stateStore.get(state) ?? null
  if (!entry) return null
  stateStore.delete(state) // dùng 1 lần — chặn replay
  saveStateFile()
  return entry.expires < Date.now() ? null : entry
}

// ── URL consent ──────────────────────────────────────────────────────────
export function buildAuthUrl(opts: { clientId: string; redirectUri: string; state: string }): string {
  const p = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    access_type: "offline", // lấy refresh token
    // BB 24.7 — scope openid email: userinfo trả về email để app hiển thị "đang
    // kết nối bằng tài khoản nào". Consent trước 12/11 chỉ xin scope blogger nên
    // email bị trống. include_granted_scopes → lần consent sau Google chỉ hỏi
    // THÊM quyền email (incremental), không hỏi lại quyền blogger.
    scope: `${BLOGGER_SCOPE} openid email`,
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

// Lấy access token mới bằng refresh token (đã nạp env) + scope token được cấp
export async function refreshAccessTokenFull(): Promise<{ accessToken: string; scope: string }> {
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
  return { accessToken: json.access_token, scope: json.scope ?? "" }
}

export async function refreshAccessToken(): Promise<string> {
  return (await refreshAccessTokenFull()).accessToken
}

// ── Kiểm định live kết nối (BB 24.7) ──────────────────────────────────────
// TB cần thấy "đang kết nối bằng tài khoản nào + token có thật sự hoạt động
// không": refresh access token rồi (1) đọc email từ userinfo (cần scope
// openid email — consent cũ không có thì trả null, không lỗi), (2) liệt kê
// blogs của tài khoản để xem token có quyền với blog đích đang pin không.
// Cache RAM 60 giây khi OK / 10 giây khi lỗi — Settings poll không dập API.
export type LiveConnectionCheck = {
  ok: boolean // refresh token còn đổi được access token
  email: string | null // email tài khoản Google đang kết nối (scope openid email)
  hasEmailScope: boolean // token có quyền đọc email hay chưa
  blogAccess: "ok" | "no-access" | "unknown" // quyền với BLOGGER_BLOG_ID đang pin
  blogName: string | null // tên blog đích khi có quyền
  blogPosts: number | null
  blogsCount: number // tổng số blog tài khoản này nhìn thấy
  error: string | null
}

const liveCache = new Map<string, { at: number; data: LiveConnectionCheck }>()

export async function liveConnectionCheck(): Promise<LiveConnectionCheck | null> {
  if (!isConnected()) return null
  const rt = googleRefreshToken()!
  const cacheKey = rt.slice(-12) // token mới sau khi consent → cache tự vô hiệu
  const hit = liveCache.get(cacheKey)
  if (hit && Date.now() - hit.at < (hit.data.ok ? 60_000 : 10_000)) return hit.data
  const out: LiveConnectionCheck = {
    ok: false,
    email: null,
    hasEmailScope: false,
    blogAccess: "unknown",
    blogName: null,
    blogPosts: null,
    blogsCount: 0,
    error: null,
  }
  try {
    const { accessToken, scope } = await refreshAccessTokenFull()
    out.ok = true
    out.hasEmailScope = /(^|\s)(openid|email)(\s|$)/.test(scope)
    const email = await getUserEmail(accessToken) // null khi thiếu scope — bình thường
    out.email = email
    const blogId = bloggerBlogId()
    const blogs = await listBlogs(accessToken)
    out.blogsCount = blogs.length
    if (blogId) {
      const mine = blogs.find((b) => b.id === blogId)
      out.blogAccess = mine ? "ok" : "no-access"
      out.blogName = mine?.name ?? null
      out.blogPosts = mine?.postsCount ?? null
    }
  } catch (e) {
    out.error = (e as Error).message
  }
  liveCache.set(cacheKey, { at: Date.now(), data: out })
  return out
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

// Đọc 1 bài theo post id — cần khi vá thanh chuyển ngôn ngữ cho bài đã đăng (BB 29)
export async function getBloggerPost(opts: {
  accessToken: string
  blogId: string
  postId: string
}): Promise<{ id?: string; url?: string; title?: string; content?: string; labels?: string[]; published?: string }> {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${opts.blogId}/posts/${opts.postId}`, {
    headers: { Authorization: `Bearer ${opts.accessToken}` },
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 250)
    throw new Error(`Blogger get post HTTP ${res.status}: ${body}`)
  }
  return (await res.json()) as { id?: string; url?: string; title?: string; content?: string; labels?: string[]; published?: string }
}

// Xoá bài live (BB 34.1): DELETE .../posts/{postId} — Blogger API v3 chuyển bài vào
// thùng rác (trash). Dùng khi đăng lại bài có tiêu đề mới (tiêu đề sai dịch thuật →
// URL mới sạch) thay vì chỉ vá nội dung.
export async function deleteBloggerPost(opts: {
  accessToken: string
  blogId: string
  postId: string
}): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${opts.blogId}/posts/${opts.postId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${opts.accessToken}` },
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 250)
    throw new Error(`Blogger delete post HTTP ${res.status}: ${body}`)
  }
}

// Sửa bài live: PATCH .../posts/{postId} — chỉ đổi các trường gửi kèm (title/content/labels).
// BB 29 — dùng khi bài đối tác ngôn ngữ kia đăng SAU: vá thêm thanh chuyển ngôn ngữ
// trỏ về bài mới mà không đụng ngày đăng / nhãn còn lại của bài cũ.
export async function updateBloggerPost(opts: {
  accessToken: string
  blogId: string
  postId: string
  title?: string
  content?: string
  labels?: string[]
}): Promise<{ id?: string; url?: string }> {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${opts.blogId}/posts/${opts.postId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${opts.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "blogger#post",
      id: opts.postId,
      ...(opts.title !== undefined ? { title: opts.title } : {}),
      ...(opts.content !== undefined ? { content: opts.content } : {}),
      ...(opts.labels !== undefined ? { labels: opts.labels.slice(0, 10) } : {}),
    }),
  })
  if (!res.ok) {
    const body = (await res.text()).slice(0, 250)
    throw new Error(`Blogger patch post HTTP ${res.status}: ${body}`)
  }
  return (await res.json()) as { id?: string; url?: string }
}
