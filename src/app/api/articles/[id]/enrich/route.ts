// POST /api/articles/[id]/enrich — BB 29 · UI-ENRICH: chạy agent ENRICHER
// ("Nghiên cứu bổ sung") cho bài đang chờ tại Cổng 2. Job chạy NỀN qua step
// machine (jobType "enrich") — POST trả jobId NGAY, không đợi LLM (3–10 phút).
// GET  ?jobId=… — poll tiến độ từng bước + báo cáo tổng (dialog đọc mỗi 3s).
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { createJob } from "@/lib/pipeline/machine"
import { findRunningEnrichJob, latestEnrichJobId, runEnrich } from "@/lib/agents/enricher"
import type { EnrichStartResponse, EnrichStatusResponse, EnrichStepView } from "@/lib/types"

export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  try {
    const article = await db.article.findUnique({ where: { id } })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })
    if (!article.contentMd) return Response.json({ error: "Bài chưa có nội dung" }, { status: 400 })
    if (article.status !== "pending_gate2") {
      return Response.json({ error: "Bài không còn đang chờ tại Cổng 2 — chỉ enrich bài chờ duyệt" }, { status: 400 })
    }

    // Đang có lượt enrich chạy cho bài này → trả lại jobId (dialog "bám" lại lượt cũ)
    const running = await findRunningEnrichJob(id)
    if (running) {
      const payload: EnrichStartResponse = { ok: true, jobId: running, alreadyRunning: true }
      return Response.json(payload)
    }

    const jobId = await createJob("enrich", { projectId: article.projectId ?? undefined })
    // fire-and-forget như gate2 approve → runPhase("publish"): runEnrich tự failJob khi lỗi
    runEnrich(jobId, id).catch((err) => console.error("enrich job lỗi hệ thống:", err))
    const payload: EnrichStartResponse = { ok: true, jobId, alreadyRunning: false }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  const jobIdParam = req.nextUrl.searchParams.get("jobId")
  try {
    let jobId = jobIdParam
    if (!jobId) {
      jobId = await latestEnrichJobId(id)
      if (!jobId) return Response.json({ error: "Chưa có lượt nghiên cứu bổ sung nào cho bài này" }, { status: 404 })
    }
    const job = await db.job.findUnique({ where: { id: jobId }, include: { steps: true } })
    if (!job || job.jobType !== "enrich") return Response.json({ error: "Không tìm thấy job enrich" }, { status: 404 })
    const mine = job.steps.some((s) => s.idempotentKey.startsWith(`enrich:${id}:`))
    if (!mine) return Response.json({ error: "Job này không thuộc bài đang mở" }, { status: 404 })

    const steps: EnrichStepView[] = [...job.steps]
      .sort((a, b) => a.stepNo - b.stepNo)
      .map((s) => ({
        name: s.name,
        status: s.status,
        error: s.error,
        output: (s.output as Record<string, unknown> | null) ?? null,
      }))
    const reportStep = steps.find((s) => s.name === "enrich:report")
    const payload: EnrichStatusResponse = {
      ok: true,
      jobId: job.id,
      status: job.status === "done" ? "done" : job.status === "failed" ? "failed" : "running",
      articleId: id,
      steps,
      report: (reportStep?.output as unknown as EnrichStatusResponse["report"]) ?? null,
      error: job.status === "failed" ? job.cronRunId : null,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
