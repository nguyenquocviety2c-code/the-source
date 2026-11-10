// GET /api/blogger/blogs — liệt kê blog của tài khoản Google đã cấp token (BB 23.4)
// TB chọn blog đúng trong wizard; không trả về blogId mặc định cứng
import { guardApi } from "@/lib/auth"
import { listBlogs, refreshAccessToken } from "@/lib/blogger/oauth"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const accessToken = await refreshAccessToken()
    const blogs = await listBlogs(accessToken)
    return Response.json({ blogs })
  } catch (e) {
    return Response.json({ error: `Không liệt kê được blog: ${(e as Error).message}` }, { status: 502 })
  }
}
