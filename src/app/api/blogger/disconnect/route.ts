// POST /api/blogger/disconnect — ngắt kết nối: xoá GOOGLE_REFRESH_TOKEN + email khỏi env (BB 3.11, 24.6)
// BLOGGER_BLOG_ID giữ nguyên — TB có thể chỉ đổi token; muốn đổi blog thì connect lại
// Lưu ý: watchdog sync token vào backup — token có thể được khôi phục lại nếu daemon revert,
// nhưng email đã xoá sẽ không quay lại nếu chưa consent lại lần nữa.
import { guardApi } from "@/lib/auth"
import { removeEnvVar } from "@/lib/env-file"

export const dynamic = "force-dynamic"

export async function POST() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    await removeEnvVar("GOOGLE_REFRESH_TOKEN")
    await removeEnvVar("GOOGLE_ACCOUNT_EMAIL") // badge "Đã kết nối — email" xoá theo (BB 24.6)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
