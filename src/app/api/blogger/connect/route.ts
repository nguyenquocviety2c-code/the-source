// POST /api/blogger/connect — TB chọn blog để đăng bài (BB 23.4)
// blogId phải thuộc listBlogs của token hiện tại (không nhận id tuỳ ý); lưu BLOGGER_BLOG_ID vào env
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { getUserEmail, listBlogs, refreshAccessToken } from "@/lib/blogger/oauth"
import { upsertEnvVar } from "@/lib/env-file"
import type { BloggerConnectResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as { blogId?: string }
  const blogId = (body.blogId || "").trim()
  if (!blogId) {
    return Response.json({ error: "Thiếu blogId" }, { status: 400 })
  }
  try {
    const accessToken = await refreshAccessToken()
    const blogs = await listBlogs(accessToken)
    const blog = blogs.find((b) => b.id === blogId)
    if (!blog) {
      return Response.json({ error: `Blog ${blogId} không thuộc tài khoản Google đã cấp token` }, { status: 400 })
    }
    await upsertEnvVar("BLOGGER_BLOG_ID", blog.id)
    // Lưu cả URL blog thực — bloggerBlogUrl() đọc env này thay vì đoán mặc định
    await upsertEnvVar("BLOGGER_BLOG_URL", blog.url)
    const email = await getUserEmail(accessToken)
    const payload: BloggerConnectResponse = {
      ok: true,
      blogId: blog.id,
      blogUrl: blog.url,
      accountEmail: email,
    }
    // blogName: thêm ngoài type — UI wizard hiển thị tên blog vừa chọn
    return Response.json({ ...payload, blogName: blog.name })
  } catch (e) {
    return Response.json({ error: `Không kết nối được Blogger: ${(e as Error).message}` }, { status: 502 })
  }
}
