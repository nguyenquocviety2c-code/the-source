// GET /api/projects — màn Dự án: đang chạy + chờ cổng + lưu trữ; charter, mốc, log hậu kiểm
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import type { ProjectCard, ProjectsResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

async function toCard(p: {
  id: string
  code: string
  title: string | null
  domain: string
  status: string
  researchQuestions: unknown
  scopeIn: string
  scopeOut: string
  keywords: unknown
  productType: string
  seedSources: unknown
  milestones: unknown
  llmBudget: number
  llmUsed: number
  charterNote: string | null
  postmortem: string | null
  createdAt: Date
  approvedAt: Date | null
  archivedAt: Date | null
}): Promise<ProjectCard> {
  const [articles, runs, gate] = await Promise.all([
    db.article.findMany({
      where: { projectId: p.id },
      select: { id: true, slug: true, title: true, status: true, tier: true, lang: true },
      orderBy: { createdAt: "asc" },
    }),
    db.agentRun.findMany({ where: { projectId: p.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.gateDecision.findFirst({ where: { gate: 1, entityId: p.id }, orderBy: { createdAt: "desc" } }),
  ])
  return {
    id: p.id,
    code: p.code,
    title: p.title,
    domain: p.domain,
    status: p.status,
    researchQuestions: (p.researchQuestions as { q: string; type: string }[]) || [],
    scopeIn: p.scopeIn,
    scopeOut: p.scopeOut,
    keywords: (p.keywords as string[]) || [],
    productType: p.productType,
    seedSources: (p.seedSources as ProjectCard["seedSources"]) || [],
    milestones: (p.milestones as ProjectCard["milestones"]) || [],
    llmBudget: p.llmBudget,
    llmUsed: p.llmUsed,
    charterNote: p.charterNote,
    postmortem: p.postmortem,
    createdAt: p.createdAt.toISOString(),
    approvedAt: p.approvedAt?.toISOString() ?? null,
    archivedAt: p.archivedAt?.toISOString() ?? null,
    gate: gate ? { decision: gate.decision, note: gate.note, decidedAt: gate.decidedAt?.toISOString() ?? null } : null,
    articles: articles,
    agentRuns: runs.map((r) => ({
      id: r.id,
      agentRole: r.agentRole,
      action: r.action,
      resultSummary: r.resultSummary,
      createdAt: r.createdAt.toISOString(),
    })),
  }
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const projects = await db.project.findMany({ orderBy: { createdAt: "desc" } })
    const pending: ProjectCard[] = []
    const active: ProjectCard[] = []
    const archived: ProjectCard[] = []
    for (const p of projects) {
      const card = await toCard(p)
      if (["pending_gate1", "paused"].includes(p.status)) pending.push(card)
      else if (["active", "in_review"].includes(p.status)) active.push(card)
      else archived.push(card) // delivered | archived | rejected
    }
    const payload: ProjectsResponse = { pending, active, archived }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
