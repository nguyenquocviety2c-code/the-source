// POST /api/blogger/disconnect — ngắt kết nối: xoá GOOGLE_REFRESH_TOKEN khỏi env (BB 3.11)
// BLOGGER_BLOG_ID giữ nguyên — TB có thể chỉ đổi token; muốn đổi blog thì connect lại
import { guardApi } from "@/lib/auth"
import { removeEnvVar } from "@/lib/env-file"

export const dynamic = "force-dynamic"

export async function POST() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    await removeEnvVar("GOOGLE_REFRESH_TOKEN")
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
