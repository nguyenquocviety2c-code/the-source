// GET /api/blogger/status — tình trạng kết nối Blogger (P4 live — BB 23.4, 24.6, 24.7)
// Wizard trong Cài đặt poll route này; accountEmail đọc từ env GOOGLE_ACCOUNT_EMAIL —
// lưu tại callback/exchange-code sau consent (BB 24.6: TB muốn thấy sẵn tài khoản đang dùng).
// BB 24.7: live = kiểm định thật — refresh access token, đọc email tài khoản, xác nhận
// token có quyền với blog đích. TB thấy "đã kết nối THẬT chưa" thay vì chỉ tin env.
import { guardApi } from "@/lib/auth"
import { config } from "@/lib/config"
import { bloggerBlogId, bloggerBlogUrl, hasOAuthClient, isConnected, liveConnectionCheck } from "@/lib/blogger/oauth"
import { envVar } from "@/lib/env-file"
import type { BloggerStatus } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  const live = await liveConnectionCheck() // null khi chưa consent; cache 60s
  const payload: BloggerStatus = {
    blogUrl: bloggerBlogUrl(),
    blogId: bloggerBlogId(),
    hasClient: hasOAuthClient(),
    connected: isConnected(),
    accountEmail: envVar("GOOGLE_ACCOUNT_EMAIL") || live?.email || null, // BB 24.7 — envVar (file-first)
    dryRun: config.publishDryRun,
    liveReady: isConnected() && !!bloggerBlogId() && !config.publishDryRun,
    live,
  }
  return Response.json(payload)
}
