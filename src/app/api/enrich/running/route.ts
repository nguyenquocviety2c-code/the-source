// GET /api/enrich/running — danh sách lượt enrich ĐANG CHẠY phía máy chủ (BB 33).
// EnrichBackgroundMonitor gọi 1 lần khi app mount để "bám lại" sau F5/đổi tab —
// thanh tiến độ chạy nền không còn mất dấu sau khi tải lại trang.
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

export const dynamic = "force-dynamic"

const ENRICH_KEY = /^enrich:([0-9a-f-]{36}):/

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const jobs = await db.job.findMany({
      where: { jobType: "enrich", status: "running" },
      include: { steps: { where: { idempotentKey: { startsWith: "enrich:" } }, take: 1 } },
      orderBy: { createdAt: "desc" },
      take: 20,
    })
    const out: { articleId: string; title: string; jobId: string }[] = []
    const seen = new Set<string>()
    for (const j of jobs) {
      const step = j.steps[0]
      const m = step?.idempotentKey.match(ENRICH_KEY)
      if (!m) continue
      const articleId = m[1]
      if (seen.has(articleId)) continue
      seen.add(articleId)
      const article = await db.article.findUnique({ where: { id: articleId }, select: { title: true } })
      if (article) out.push({ articleId, title: article.title, jobId: j.id })
    }
    return Response.json(out)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
