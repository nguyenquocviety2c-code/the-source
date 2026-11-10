// GET /api/schedule — Lịch đăng (gọn) · PATCH — TB chỉnh giờ đăng (BB 9.2)
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { isLiveReady } from "@/lib/publish/adapters"
import { config } from "@/lib/config"
import type { ScheduleResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const rows = await db.publishSchedule.findMany({
      include: { article: { include: { project: true } } },
      orderBy: { plannedAt: "asc" },
    })
    const items = rows.map((s) => ({
      id: s.id,
      articleId: s.articleId,
      articleTitle: s.article.title,
      articleSlug: s.article.slug,
      lang: s.article.lang,
      projectCode: s.article.project?.code ?? null,
      platform: s.platform,
      plannedAt: s.plannedAt.toISOString(),
      status: s.status,
      canonicalUrl: s.canonicalUrl,
      remoteId: s.remoteId,
      publishedAt: s.publishedAt?.toISOString() ?? null,
      note: s.note,
    }))
    const payload: ScheduleResponse = {
      dryRun: config.publishDryRun,
      liveReady: await isLiveReady(),
      items,
      counts: {
        planned: items.filter((i) => i.status === "planned").length,
        published: items.filter((i) => i.status === "published").length,
        blocked: items.filter((i) => i.status === "blocked").length,
      },
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as { id?: string; plannedAt?: string }
  if (!body.id || !body.plannedAt) {
    return Response.json({ error: "Thiếu id/plannedAt" }, { status: 400 })
  }
  const when = new Date(body.plannedAt)
  if (isNaN(when.getTime())) return Response.json({ error: "plannedAt không hợp lệ" }, { status: 400 })
  try {
    const row = await db.publishSchedule.update({
      where: { id: body.id },
      data: { plannedAt: when },
    })
    return Response.json({ ok: true, id: row.id, plannedAt: row.plannedAt.toISOString() })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
