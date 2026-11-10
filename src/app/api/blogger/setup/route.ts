// POST /api/blogger/setup — TB dán OAuth client vào wizard (BB 23.4 bước 5)
// Lưu GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET vào env sandbox (BB 3.11 — không vào DB/repo)
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { upsertEnvVar } from "@/lib/env-file"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as { clientId?: string; clientSecret?: string }
  const clientId = (body.clientId || "").trim()
  const clientSecret = (body.clientSecret || "").trim()
  // Client ID chuẩn Google luôn kết thúc bằng *.apps.googleusercontent.com
  if (!/\.apps\.googleusercontent\.com$/.test(clientId)) {
    return Response.json({ error: "Client ID không đúng định dạng *.apps.googleusercontent.com" }, { status: 400 })
  }
  if (!clientSecret) {
    return Response.json({ error: "Client Secret không được để trống" }, { status: 400 })
  }
  try {
    await upsertEnvVar("GOOGLE_CLIENT_ID", clientId)
    await upsertEnvVar("GOOGLE_CLIENT_SECRET", clientSecret)
    return Response.json({ ok: true, hasClient: true })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
