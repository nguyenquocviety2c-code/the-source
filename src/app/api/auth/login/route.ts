import { NextRequest } from "next/server"
import { setSessionCookie } from "@/lib/auth"

// Đơn nhân sự: bỏ kiểm mật khẩu — luôn thành công (TB 09/12: gỡ màn đăng nhập).
// Giữ endpoint để cron (login → chạy pipeline) và script cũ vẫn chạy unchanged —
// payload {"password":…} được chấp nhận nhưng không kiểm tra.
export async function POST(_req: NextRequest) {
  await setSessionCookie()
  return Response.json({ ok: true })
}
