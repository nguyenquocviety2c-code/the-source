import { NextRequest } from "next/server"
import { config } from "@/lib/config"
import { setSessionCookie } from "@/lib/auth"

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { password?: string }
  if ((body.password || "") !== config.tbPassword) {
    return Response.json({ error: "Sai mật khẩu" }, { status: 401 })
  }
  await setSessionCookie()
  return Response.json({ ok: true })
}
