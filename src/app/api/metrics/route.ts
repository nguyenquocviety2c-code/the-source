// GET /api/metrics — K4 (04/12 — đánh giá kiến trúc): đo lường vận hành THẬT
// tổng hợp từ nguồn dữ liệu sẵn có (không thêm bảng mới):
//   1. llmProcess — bộ đếm in-process của llm.ts (từ lúc boot; PM2 giữ process
//      sống lâu, restart thì reset — nhãn hiển thị ghi rõ điều đó)
//   2. llmBudget — llmUsed/llmBudget theo dự án (DB)
//   3. steps — thời gian trung vị/trung bình THEO LOẠI BƯỚC pipeline 7 ngày
//      (JobStep startedAt/finishedAt đã ghi sẵn từ step machine)
//   4. evals — đếm RetrievalEval golden/shadow + lượt golden gần nhất (nhịp K2)
//   5. reviews — hội đồng chấm mù 30 ngày (số lượt chấm, bài, điểm TB, tỷ lệ đạt)
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { llmStats } from "@/lib/agents/llm"
import type { MetricsResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

function median(xs: number[]): number {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

// gộp tên bước về nhóm ổn định: publish:<slug>:translate → publish:translate;
// research:draft_en giữ nguyên; các pha khác lấy 2 phân đoạn đầu (vd scout:propose_charters)
function normStepName(name: string): string {
  if (name.startsWith("publish:")) return `publish:${name.split(":").slice(-1)[0]}`
  return name.split(":").slice(0, 2).join(":")
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const [projects, steps, evalGroup, lastGolden, reviews] = await Promise.all([
      db.project.findMany({ select: { code: true, llmBudget: true, llmUsed: true } }),
      db.jobStep.findMany({
        where: { status: "done", startedAt: { gte: since7d }, finishedAt: { not: null } },
        select: { name: true, startedAt: true, finishedAt: true },
        take: 4000,
      }),
      db.retrievalEval.groupBy({ by: ["kind"], _count: { _all: true } }),
      db.retrievalEval.findFirst({
        where: { kind: "golden" },
        orderBy: { createdAt: "desc" },
        select: { runId: true, createdAt: true },
      }),
      db.review.findMany({ where: { createdAt: { gte: since30d } }, select: { total: true, verdict: true, articleId: true } }),
    ])

    const byName = new Map<string, number[]>()
    for (const s of steps) {
      if (!s.finishedAt || !s.startedAt) continue
      const ms = s.finishedAt.getTime() - s.startedAt.getTime()
      if (ms < 0) continue
      const k = normStepName(s.name)
      const arr = byName.get(k) ?? []
      arr.push(ms)
      byName.set(k, arr)
    }
    const stepStats = [...byName.entries()]
      .map(([name, arr]) => ({
        name,
        n: arr.length,
        medianMs: median(arr),
        avgMs: Math.round(arr.reduce((s, x) => s + x, 0) / arr.length),
      }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 12)

    const st = llmStats()
    const evalCount = (kind: string) => evalGroup.find((g) => g.kind === kind)?._count._all ?? 0
    const payload: MetricsResponse = {
      llmProcess: {
        bootAt: new Date(st.bootAt).toISOString(),
        calls: st.calls,
        ok: st.ok,
        failed: st.failed,
        avgMs: st.calls > 0 ? Math.round(st.totalMs / st.calls) : null,
        maxMs: st.maxMs,
        lastAt: st.lastAt != null ? new Date(st.lastAt).toISOString() : null,
      },
      llmBudget: {
        used: projects.reduce((s, p) => s + p.llmUsed, 0),
        budget: projects.reduce((s, p) => s + p.llmBudget, 0),
        projects: projects.map((p) => ({ code: p.code, used: p.llmUsed, budget: p.llmBudget })),
      },
      steps: stepStats,
      evals: {
        golden: evalCount("golden"),
        shadow: evalCount("shadow"),
        lastGoldenAt: lastGolden?.createdAt?.toISOString() ?? null,
        lastGoldenRunId: lastGolden?.runId ?? null,
      },
      reviews: {
        n30d: reviews.length,
        articles: new Set(reviews.map((r) => r.articleId)).size,
        avgTotal: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.total, 0) / reviews.length) * 100) / 100 : null,
        passRate: reviews.length ? reviews.filter((r) => r.verdict).length / reviews.length : null,
      },
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
