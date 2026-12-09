import { NextRequest } from "next/server"
import { createHash, timingSafeEqual } from "crypto"
import { setSessionCookie } from "@/lib/auth"
import { config } from "@/lib/config"

// Đơn nhân sự (AUDIT 08/12 — C-01): kiểm mật khẩu TB từ env TB_PASSWORD bằng so
// sánh timing-safe (sha256 normalize độ dài trước khi timingSafeEqual). Trước đây
// endpoint luôn trả ok:true — ai reach được app đều vào được toàn bộ API admin.
// Cron/pipeline script giữ nguyên giao thức: POST {"password":"…"} → cookie 30 ngày.
// M-03 (phần nhẹ, in-process): 5 lần sai / 10 phút → 429 — chặn brute-force chậm.
const WINDOW_MS = 10 * 60_000
const MAX_FAILS = 5
const g = globalThis as unknown as { tsLoginFails?: number[] }

function passwordOk(input: string): boolean {
  const a = createHash("sha256").update(input).digest()
  const b = createHash("sha256").update(config.tbPassword).digest()
  return timingSafeEqual(a, b)
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { password?: string }
  const now = Date.now()
  const fails = (g.tsLoginFails ??= []).filter((t) => now - t < WINDOW_MS)
  g.tsLoginFails = fails
  if (fails.length >= MAX_FAILS) {
    return Response.json(
      { error: "Quá nhiều lần sai mật khẩu — thử lại sau 10 phút" },
      { status: 429 },
    )
  }
  let ok = false
  let secretMissing = false
  try {
    ok = typeof body.password === "string" && body.password.length > 0 && passwordOk(body.password)
  } catch {
    secretMissing = true // config.tbPassword ném lỗi — TB_PASSWORD chưa có trong env
  }
  if (secretMissing) {
    return Response.json({ error: "TB_PASSWORD chưa cấu hình trong env máy chủ" }, { status: 503 })
  }
  if (!ok) {
    fails.push(now)
    await new Promise((r) => setTimeout(r, 800)) // giảm tốc brute-force
    return Response.json({ ok: false, error: "Sai mật khẩu" }, { status: 401 })
  }
  g.tsLoginFails = []
  await setSessionCookie()
  return Response.json({ ok: true })
}
