// GET /api/library — Thư viện (BB 9.2 ⭐): lọc "từ ngày – đến ngày" + trạng thái/nền tảng/dự án/khối
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import type { LibraryItem, LibraryResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const sp = req.nextUrl.searchParams
    const from = sp.get("from")
    const to = sp.get("to")
    const status = sp.get("status") || ""
    const platform = sp.get("platform") || ""
    const project = sp.get("project") || ""
    const domain = sp.get("domain") || ""
    const q = (sp.get("q") || "").trim()
    const lang = sp.get("lang") || ""

    const where: Record<string, unknown> = {}
    const dateField: "createdAt" | "publishedAt" = sp.get("dateField") === "published" ? "publishedAt" : "createdAt"
    if (from || to) {
      const filter: Record<string, Date> = {}
      if (from) filter.gte = new Date(`${from}T00:00:00Z`)
      if (to) filter.lte = new Date(`${to}T23:59:59Z`)
      where[dateField] = filter
    }
    if (status) where.status = status
    if (domain) where.project = { ...(where.project as Record<string, unknown>), domain }
    if (project) where.projectId = project
    if (q) {
      where.OR = [{ title: { contains: q } }, { summary: { contains: q } }]
    }
    if (lang) where.lang = lang

    const rows = await db.article.findMany({
      where,
      include: { project: true, schedules: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    })

    let items: LibraryItem[] = rows.map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      summary: a.summary,
      tier: a.tier,
      lang: a.lang,
      status: a.status,
      platforms: a.schedules.map((s) => s.platform),
      projectCode: a.project?.code ?? null,
      domain: a.project?.domain ?? null,
      wordCount: a.wordCount,
      publishedAt: a.publishedAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    }))

    if (platform) {
      items = items.filter((i) => i.platforms.includes(platform))
    }

    const payload: LibraryResponse = { articles: items, total: items.length }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
