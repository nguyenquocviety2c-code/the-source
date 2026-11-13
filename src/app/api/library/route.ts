// GET /api/library — Thư viện (BB 9.2 ⭐): lọc khoảng ngày + trạng thái/nền tảng/dự án/khối.
// Danh sách CHỈ hiện BẢN GÓC EN — bản dịch VN (bài con) mở qua nút "Mở bản VI"
// trong trình đọc (yêu cầu TB 13/11/2026); badge nền tảng gộp cả lịch của bản VN.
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
    // Thư viện chỉ liệt kê bản gốc EN — bản dịch VN (parentArticleId ≠ null) chỉ
    // xem qua nút "Mở bản VI" trong trình đọc. (Khi lọc lang rõ ràng thì vẫn trả.)
    if (!lang) where.parentArticleId = null

    const rows = await db.article.findMany({
      where,
      include: { project: true, schedules: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    })

    // Gộp nền tảng + ngày đăng của bản dịch VN (bài con) vào thẻ bài gốc EN —
    // lọc nền tảng "blogger" vẫn tìm được bài EN có bản VI đã đăng Blogger.
    const children = await db.article.findMany({
      where: { parentArticleId: { in: rows.map((a) => a.id) } },
      include: { schedules: true },
    })
    const childByParent = new Map<string, { platforms: Set<string>; publishedAt: Date | null }>()
    for (const c of children) {
      const cur = childByParent.get(c.parentArticleId!) ?? { platforms: new Set<string>(), publishedAt: null }
      for (const s of c.schedules) cur.platforms.add(s.platform)
      if (c.publishedAt && (!cur.publishedAt || c.publishedAt > cur.publishedAt)) cur.publishedAt = c.publishedAt
      childByParent.set(c.parentArticleId!, cur)
    }

    let items: LibraryItem[] = rows.map((a) => {
      const child = childByParent.get(a.id)
      const platforms = new Set(a.schedules.map((s) => s.platform))
      child?.platforms.forEach((p) => platforms.add(p))
      const publishedAt =
        a.publishedAt && (!child?.publishedAt || a.publishedAt >= child.publishedAt) ? a.publishedAt : (child?.publishedAt ?? a.publishedAt)
      return {
        id: a.id,
        slug: a.slug,
        title: a.title,
        summary: a.summary,
        tier: a.tier,
        lang: a.lang,
        status: a.status,
        platforms: Array.from(platforms),
        projectCode: a.project?.code ?? null,
        domain: a.project?.domain ?? null,
        wordCount: a.wordCount,
        publishedAt: publishedAt?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      }
    })

    if (platform) {
      items = items.filter((i) => i.platforms.includes(platform))
    }

    const payload: LibraryResponse = { articles: items, total: items.length }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
