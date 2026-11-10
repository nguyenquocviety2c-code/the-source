// GET /api/library/[slug] — trình đọc: bài + nguồn chú thích (bấm ra DOI) + phụ lục + review + lịch sử
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { doiUrl } from "@/lib/research/doi"
import type { ArticleDetail } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { slug } = await ctx.params
  try {
    const article = await db.article.findUnique({
      where: { slug },
      include: {
        project: true,
        parentArticle: true,
        translations: true,
        sources: { include: { source: true } },
        reviews: true,
        schedules: true,
        metrics: { orderBy: { metricDate: "asc" } },
      },
    })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })

    const detail: ArticleDetail = {
      id: article.id,
      slug: article.slug,
      title: article.title,
      summary: article.summary,
      tier: article.tier,
      lang: article.lang,
      status: article.status,
      wordCount: article.wordCount,
      publishedAt: article.publishedAt?.toISOString() ?? null,
      createdAt: article.createdAt.toISOString(),
      updatedAt: article.updatedAt.toISOString(),
      githubPath: article.githubPath,
      contentMd: article.contentMd,
      appendix: article.appendix,
      projectCode: article.project?.code ?? null,
      domain: article.project?.domain ?? null,
      parent: article.parentArticle ? { slug: article.parentArticle.slug, title: article.parentArticle.title } : null,
      translations: article.translations.map((t) => ({ slug: t.slug, title: t.title, lang: t.lang })),
      sources: article.sources
        .sort((a, b) => a.citationNo - b.citationNo)
        .map((link) => ({
          citationNo: link.citationNo,
          claimText: link.claimText,
          roleInArg: link.roleInArg,
          sourceTitle: link.source.title,
          doi: link.source.doi,
          doiUrl: doiUrl(link.source.doi),
          venue: link.source.venue,
          pubYear: link.source.pubDate?.getUTCFullYear() ?? null,
          trustScore: link.source.trustScore,
          retracted: link.source.retracted,
          sourceKind: link.source.sourceKind,
        })),
      reviews: [...article.reviews]
        .sort((a, b) => a.reviewer.localeCompare(b.reviewer))
        .map((r) => ({
          reviewer: r.reviewer,
          total: r.total,
          verdict: r.verdict,
          scores: (r.scores as Record<string, unknown>) ?? {},
          notes: r.notes,
          createdAt: r.createdAt.toISOString(),
        })),
      publish: article.schedules.map((s) => ({
        platform: s.platform,
        status: s.status,
        plannedAt: s.plannedAt.toISOString(),
        publishedAt: s.publishedAt?.toISOString() ?? null,
        canonicalUrl: s.canonicalUrl,
        note: s.note,
      })),
      metrics: article.metrics.map((m) => ({
        platform: m.platform,
        metricDate: m.metricDate.toISOString(),
        views: m.views,
        reads: m.reads,
        engagements: m.engagements,
        followers: m.followers,
        earnings: m.earnings,
      })),
    }
    return Response.json(detail)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
