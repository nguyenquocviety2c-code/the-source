import { guardApi } from "@/lib/auth"

// GET /api/auth/session — UI kiểm phiên lúc mở app: 200 {ok:true} khi đã đăng
// nhập, 401 khi chưa (màn đăng nhập hiện lên). Không tiết lộ gì thêm.
export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  return Response.json({ ok: true })
}
