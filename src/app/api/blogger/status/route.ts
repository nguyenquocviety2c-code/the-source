// GET /api/blogger/status — tình trạng kết nối Blogger (P4 live — BB 23.4, 24.6)
// Wizard trong Cài đặt poll route này; accountEmail đọc từ env GOOGLE_ACCOUNT_EMAIL —
// lưu tại callback/exchange-code sau consent (BB 24.6: TB muốn thấy sẵn tài khoản đang dùng)
import { guardApi } from "@/lib/auth"
import { config } from "@/lib/config"
import { bloggerBlogId, bloggerBlogUrl, hasOAuthClient, isConnected } from "@/lib/blogger/oauth"
import type { BloggerStatus } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  const payload: BloggerStatus = {
    blogUrl: bloggerBlogUrl(),
    blogId: bloggerBlogId(),
    hasClient: hasOAuthClient(),
    connected: isConnected(),
    accountEmail: process.env.GOOGLE_ACCOUNT_EMAIL || null,
    dryRun: config.publishDryRun,
    liveReady: isConnected() && !!bloggerBlogId() && !config.publishDryRun,
  }
  return Response.json(payload)
}
