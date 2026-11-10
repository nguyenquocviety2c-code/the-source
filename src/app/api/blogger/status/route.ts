// GET /api/blogger/status — tình trạng kết nối Blogger (P4 live — BB 23.4)
// Wizard trong Cài đặt poll route này; accountEmail để null — email không lưu env (BB 3.11),
// chỉ hiển thị từ luồng connect (redirect ?blogger=ok&email=... hoặc response connect)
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
    accountEmail: null,
    dryRun: config.publishDryRun,
    liveReady: isConnected() && !!bloggerBlogId() && !config.publishDryRun,
  }
  return Response.json(payload)
}
