// GET /api/overview — màn Bảng điều khiển: "Hôm nay" (BB 9.2)
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { graphStats } from "@/lib/graph"
import { config } from "@/lib/config"
import type { JobDTO, OverviewResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

function toJobDTO(j: {
  id: string
  jobType: string
  status: string
  createdAt: Date
  finishedAt: Date | null
  cronRunId: string | null
  steps: { name: string; status: string; startedAt: Date | null; finishedAt: Date | null; error: string | null }[]
  project?: { code: string | null } | null
}): JobDTO {
  return {
    id: j.id,
    jobType: j.jobType,
    projectCode: j.project?.code ?? null,
    status: j.status,
    createdAt: j.createdAt.toISOString(),
    finishedAt: j.finishedAt?.toISOString() ?? null,
    note: j.cronRunId,
    steps: j.steps.map((s) => ({
      name: s.name,
      status: s.status,
      startedAt: s.startedAt?.toISOString() ?? null,
      finishedAt: s.finishedAt?.toISOString() ?? null,
      error: s.error,
    })),
  }
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const [gate1, gate2, gate3, activeJobs, recentJobsRaw, recentSources, sourcesTotal, newLast7d, gstats, articles, metrics, llmProjects, activity] =
      await Promise.all([
        db.gateDecision.count({ where: { gate: 1, decision: "pending" } }),
        db.gateDecision.count({ where: { gate: 2, decision: "pending" } }),
        db.gateDecision.count({ where: { gate: 3, decision: "pending" } }),
        db.job.findMany({
          where: { status: { in: ["running", "queued"] } },
          include: { steps: true, project: true },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
        db.job.findMany({ include: { steps: true, project: true }, orderBy: { createdAt: "desc" }, take: 12 }),
        db.source.findMany({
          where: { retracted: false },
          orderBy: [{ trustScore: "desc" }, { pubDate: "desc" }],
          take: 8,
          select: { id: true, title: true, venue: true, pubDate: true, trustScore: true, sourceKind: true, retracted: true, doi: true },
        }),
        db.source.count(),
        db.source.count({ where: { ingestedAt: { gte: since7d } } }),
        graphStats(),
        db.article.findMany({ select: { status: true } }),
        db.articleMetric.findMany({
          where: { metricDate: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
          orderBy: { metricDate: "asc" },
        }),
        db.project.findMany({ select: { code: true, llmBudget: true, llmUsed: true } }),
        db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
      ])

    const byStatus: Record<string, number> = {}
    for (const a of articles) byStatus[a.status] = (byStatus[a.status] || 0) + 1

    const views7d = metrics.filter((m) => m.metricDate >= since7d).reduce((s, m) => s + m.views, 0)
    const reads7d = metrics.filter((m) => m.metricDate >= since7d).reduce((s, m) => s + m.reads, 0)
    const engagements7d = metrics.filter((m) => m.metricDate >= since7d).reduce((s, m) => s + m.engagements, 0)
    const byDate = new Map<string, number>()
    for (const m of metrics) {
      const key = m.metricDate.toISOString().slice(0, 10)
      byDate.set(key, (byDate.get(key) || 0) + m.views)
    }
    const series = [...byDate.entries()].map(([date, views]) => ({ date, views })).slice(-14)

    const payload: OverviewResponse = {
      today: new Date().toISOString(),
      gates: { gate1, gate2, gate3 },
      pipeline: {
        activeJobs: activeJobs.map(toJobDTO),
        recentJobs: recentJobsRaw.map(toJobDTO),
      },
      sources: {
        total: sourcesTotal,
        newLast7d,
        recent: recentSources.map((s) => ({
          ...s,
          pubDate: s.pubDate?.toISOString() ?? null,
        })),
      },
      graph: gstats,
      articles: { total: articles.length, byStatus },
      metrics: { views7d, reads7d, engagements7d, series },
      llm: {
        used: llmProjects.reduce((s, p) => s + p.llmUsed, 0),
        budget: llmProjects.reduce((s, p) => s + p.llmBudget, 0),
        projects: llmProjects.map((p) => ({ code: p.code, used: p.llmUsed, budget: p.llmBudget })),
      },
      activity: activity.map((a) => ({
        id: a.id,
        agentRole: a.agentRole,
        action: a.action,
        resultSummary: a.resultSummary,
        createdAt: a.createdAt.toISOString(),
      })),
      dryRun: config.publishDryRun,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
