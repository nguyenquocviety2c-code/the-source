import { NextRequest } from "next/server"
import { setSessionCookie } from "@/lib/auth"

// Đơn nhân sự: bỏ kiểm mật khẩu — luôn thành công.
// Giữ endpoint để cron (login → chạy pipeline) và script cũ vẫn chạy unchanged.
export async function POST(_req: NextRequest) {
  await setSessionCookie()
  return Response.json({ ok: true })
}
