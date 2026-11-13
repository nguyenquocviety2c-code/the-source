// STEP MACHINE (BB 4.12) — trái tim vận hành:
//  - mọi việc chạy qua job + job_steps, mỗi step có idempotent_key duy nhất TOÀN CỤC (do caller đặt theo chu kỳ logic)
//  - lượt wake-up sau TIẾP TỤC từ điểm dừng: step `done` bị skip (↷) và TRẢ LẠI output cũ; step `failed` chạy lại
//  - HỒI SỨC khi thức dậy (17.1 A5): step `running` >30' (process đã chết) → failed → xếp chạy lại theo key
import { db } from "../db"
import { Prisma } from "@prisma/client"
import { uuidv4 } from "../ids"

export type StepResult = Record<string, unknown>

export type StepOutcome = {
  result: StepResult | null
  skipped: boolean
  skipReason?: string
}

export type StepRunner = {
  jobId: string
  jobType: string
  /** Chạy step theo idempotent key; done → skip (↷) trả output cũ; failed → chạy lại */
  runStep: (name: string, key: string, fn: () => Promise<StepResult>) => Promise<StepOutcome>
  setProgress: (msg: string) => Promise<void>
  failJob: (msg: string) => Promise<void>
  finishJob: (summary?: StepResult) => Promise<void>
}

export async function reviveStaleSteps(): Promise<number> {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000)
  const stale = await db.jobStep.findMany({
    where: { status: "running", startedAt: { lt: cutoff } },
    take: 100,
  })
  for (const s of stale) {
    await db.jobStep.update({
      where: { id: s.id },
      data: { status: "failed", error: "hồi sức: step kẹt running từ lượt trước (A5)", finishedAt: new Date() },
    })
  }
  // FIX rà soát 11/2026: đóng cả JOB ZOMBIE — job "running" mà step cuối đã
  // fail hết >30' (process chết giữa chừng) trước đây kẹt mãi ở trạng thái
  // running, làm dashboard đếm sai "đang chạy" và không bao giờ tự đóng.
  if (stale.length > 0) {
    await db.job.updateMany({
      where: {
        status: "running",
        createdAt: { lt: cutoff },
        steps: { none: { status: "running" } },
      },
      data: { status: "failed", finishedAt: new Date(), cronRunId: "hồi sức: job kẹt running từ lượt trước (A5)" },
    })
  }
  return stale.length
}

export async function createJob(jobType: string, opts?: { projectId?: string }): Promise<string> {
  const job = await db.job.create({
    data: { id: uuidv4(), jobType, projectId: opts?.projectId, status: "running" },
  })
  return job.id
}

export async function makeRunner(jobId: string, jobType: string): Promise<StepRunner> {
  let stepNo = (await db.jobStep.count({ where: { jobId } }))

  const runner: StepRunner = {
    jobId,
    jobType,
    async runStep(name, key, fn) {
      const prior = await db.jobStep.findUnique({ where: { idempotentKey: key } })
      if (prior?.status === "done") {
        return { result: (prior.output as StepResult) ?? {}, skipped: true, skipReason: "done ở lượt trước (↷)" }
      }
      if (prior?.status === "running" && prior.startedAt && Date.now() - prior.startedAt.getTime() < 30 * 60 * 1000 && prior.jobId !== jobId) {
        return { result: null, skipped: true, skipReason: "step đang chạy ở job khác" }
      }
      stepNo += 1
      const step = prior
        ? await db.jobStep.update({
            where: { id: prior.id },
            data: { status: "running", startedAt: new Date(), jobId, name, stepNo, error: null },
          })
        : await db.jobStep.create({
            data: { id: uuidv4(), jobId, stepNo, name, status: "running", idempotentKey: key, startedAt: new Date() },
          })
      try {
        const output = await fn()
        await db.jobStep.update({
          where: { id: step.id },
          data: { status: "done", output: output as Prisma.InputJsonValue, finishedAt: new Date() },
        })
        return { result: output, skipped: false }
      } catch (e) {
        const msg = (e as Error).message || String(e)
        await db.jobStep.update({
          where: { id: step.id },
          data: { status: "failed", error: msg.slice(0, 500), finishedAt: new Date() },
        })
        throw e
      }
    },
    async setProgress(msg) {
      await db.job.update({ where: { id: jobId }, data: { cronRunId: msg.slice(0, 200) } })
    },
    async failJob(msg) {
      await db.job.update({
        where: { id: jobId },
        data: { status: "failed", finishedAt: new Date(), cronRunId: msg.slice(0, 200) },
      })
    },
    async finishJob(summary) {
      await db.job.update({
        where: { id: jobId },
        data: { status: "done", finishedAt: new Date(), cronRunId: JSON.stringify(summary ?? {}).slice(0, 200) },
      })
    },
  }
  return runner
}
