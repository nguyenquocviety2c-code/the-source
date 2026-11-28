// GET /api/overview — màn Bảng điều khiển: "Hôm nay" (BB 9.2 + 25.1)
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { graphStats } from "@/lib/graph"
import { config } from "@/lib/config"
import { googleRefreshToken, isConnected, liveConnectionCheck } from "@/lib/blogger/oauth"
import { envVar } from "@/lib/env-file"
import type { JobDTO, OverviewResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

// ── Cache pill Google cho overview (BB 25.1) ───────────────────────────
// Shell poll overview mỗi 60s — nếu gọi live check mỗi lần, request chờ
// Google 2–3s liên tục (poll trùng đúng TTL 60s của cache oauth lib).
// Cache riêng 5 phút, khoá theo vân refresh token: consent mới (token mới)
// tự vô hiệu — pill cập nhật ngay sau khi reconnect, không bao giờ stale.
type GooglePill = OverviewResponse["google"]
let pillCache: { at: number; rtKey: string; data: GooglePill } | null = null
const PILL_TTL_MS = 5 * 60_000

async function googlePill(): Promise<GooglePill> {
  const rt = googleRefreshToken()
  if (!rt || !isConnected()) {
    return { connected: false, accountEmail: null, liveOk: false, blogAccess: "unknown" }
  }
  const rtKey = rt.slice(-12)
  if (pillCache && pillCache.rtKey === rtKey && Date.now() - pillCache.at < PILL_TTL_MS) {
    return pillCache.data
  }
  const live = await liveConnectionCheck()
  const data: GooglePill = {
    connected: true,
    accountEmail: envVar("GOOGLE_ACCOUNT_EMAIL") || live?.email || null,
    liveOk: live?.ok ?? false,
    blogAccess: live?.blogAccess ?? "unknown",
  }
  pillCache = { at: Date.now(), rtKey, data }
  return data
}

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
    // BB 25.1 — pill Google chạy song song với DB (live check chờ Google
    // 2–3s khi cache lạnh — không chặn chuỗi DB nữa), kết quả cache 5 phút
    const googlePromise = googlePill().catch((): GooglePill => ({
      connected: isConnected(),
      accountEmail: envVar("GOOGLE_ACCOUNT_EMAIL") || null,
      liveOk: false,
      blogAccess: "unknown",
    }))
    const [gate1, gate2, gate3, activeJobs, recentJobsRaw, recentSources, sourcesTotal, newLast7d, gstats, articlesByStatus, articlesTotal, metrics, llmProjects, activity, google] =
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
        db.job.findMany({ include: { steps: true, project: true }, orderBy: { createdAt: "desc" }, take: 10 }), // TB 28/11: mọi danh sách tab đều tối đa 10 mục
        db.source.findMany({
          where: { retracted: false },
          orderBy: [{ trustScore: "desc" }, { pubDate: "desc" }],
          take: 10, // TB 28/11: 8 → 10 — cố định 10 mục/tab
          select: { id: true, title: true, venue: true, pubDate: true, trustScore: true, sourceKind: true, retracted: true, doi: true },
        }),
        db.source.count(),
        db.source.count({ where: { ingestedAt: { gte: since7d } } }),
        graphStats(),
        // TỐI ƯU rà soát 11/2026: groupBy + count thay vì load TOÀN BỘ bài chỉ để đếm
        db.article.groupBy({ by: ["status"], _count: { _all: true } }),
        db.article.count(),
        db.articleMetric.findMany({
          where: { metricDate: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
          orderBy: { metricDate: "asc" },
        }),
        db.project.findMany({ select: { code: true, llmBudget: true, llmUsed: true } }),
        db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
        googlePromise,
      ])

    const byStatus: Record<string, number> = {}
    for (const g of articlesByStatus) byStatus[g.status] = g._count._all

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
      articles: { total: articlesTotal, byStatus },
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
      google,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
