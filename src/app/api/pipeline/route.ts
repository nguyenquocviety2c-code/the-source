// GET /api/pipeline — jobs + steps (step machine giám sát) · POST — chạy pha ngay (cron hoặc tay)
// 28/11 — AUTO-VI: pha research sau chỉnh sửa đã tự mở job dịch + soát VI cho bài
// đạt ≥ 8 khi đóng gói lên Cổng 2 (xem gate2_package trong lib/pipeline/phases.ts).
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { runPhase, type PhaseName } from "@/lib/pipeline/phases"
import type { JobDTO, PipelineResponse } from "@/lib/types"

export const dynamic = "force-dynamic"
export const maxDuration = 300

const PHASES: PhaseName[] = ["ingest", "scout", "research", "review", "publish", "consolidate"]

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const jobs = await db.job.findMany({
      include: { steps: true, project: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    })
    const payload: PipelineResponse = {
      jobs: jobs.map((j) => ({
        id: j.id,
        jobType: j.jobType,
        projectCode: j.project?.code ?? null,
        status: j.status,
        createdAt: j.createdAt.toISOString(),
        finishedAt: j.finishedAt?.toISOString() ?? null,
        note: j.cronRunId,
        steps: j.steps
          .sort((a, b) => a.stepNo - b.stepNo)
          .map((s) => ({
            name: s.name,
            status: s.status,
            startedAt: s.startedAt?.toISOString() ?? null,
            finishedAt: s.finishedAt?.toISOString() ?? null,
            error: s.error,
          })),
      })),
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as { phase?: string; projectId?: string }
  const phase = body.phase as PhaseName | undefined
  if (!phase || !PHASES.includes(phase)) {
    return Response.json({ error: `phase phải thuộc ${PHASES.join(", ")}` }, { status: 400 })
  }
  try {
    const result = await runPhase(phase, { projectId: body.projectId })
    return Response.json(result)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
