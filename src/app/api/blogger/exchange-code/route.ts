// POST /api/blogger/exchange-code — luồng desktop (BB 23.4): TB dán URL redirect (chứa ?code=...) hoặc code trần
// input có "code=" → trích param code bằng URL parsing; không → dùng nguyên làm code
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import {
  bloggerBlogId,
  bloggerBlogUrl,
  exchangeCode,
  getUserEmail,
  googleClientId,
  googleClientSecret,
} from "@/lib/blogger/oauth"
import { upsertEnvVar } from "@/lib/env-file"
import type { BloggerConnectResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

const DEFAULT_REDIRECT_URI = "http://localhost:3000/api/blogger/callback" // desktop client (BB 23.4)

// Trích code từ URL đầy đủ hoặc chuỗi query rời
function extractCode(input: string): string {
  const raw = input.trim()
  if (!raw.includes("code=")) return raw // code trần
  try {
    return new URL(raw).searchParams.get("code") || ""
  } catch {
    const qs = raw.slice(raw.indexOf("?") + 1)
    return new URLSearchParams(qs).get("code") || ""
  }
}

export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as { input?: string; redirectUri?: string }
  try {
    const code = extractCode(body.input || "")
    if (!code) {
      return Response.json({ error: "Không tìm thấy mã code trong input" }, { status: 400 })
    }
    const clientId = googleClientId()
    const clientSecret = googleClientSecret()
    if (!clientId || !clientSecret) {
      return Response.json({ error: "Chưa có GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET — nhập ở bước 5" }, { status: 400 })
    }
    const redirectUri = (body.redirectUri || "").trim() || DEFAULT_REDIRECT_URI
    const tokens = await exchangeCode({ code, clientId, clientSecret, redirectUri })
    if (tokens.refreshToken) {
      await upsertEnvVar("GOOGLE_REFRESH_TOKEN", tokens.refreshToken) // BB 3.11 — env sandbox, không log
    }
    const email = await getUserEmail(tokens.accessToken)
    if (email) {
      // BB 24.6 — TB muốn thấy sẵn tài khoản đang dùng: lưu email vào env như luồng callback
      await upsertEnvVar("GOOGLE_ACCOUNT_EMAIL", email)
    }
    const payload: BloggerConnectResponse = {
      ok: true,
      blogId: bloggerBlogId(),
      blogUrl: bloggerBlogUrl(),
      accountEmail: email,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
