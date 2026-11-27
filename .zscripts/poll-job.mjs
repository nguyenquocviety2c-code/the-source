// Poll job pipeline mới nhất của 1 project (hoặc theo jobId) — dùng: bun .zscripts/poll-job.mjs <projectId> [jobId]
import { readFileSync } from "fs"
import { PrismaClient } from "@prisma/client"

process.env.DATABASE_URL = readFileSync(".env", "utf8").match(/DATABASE_URL=(.*)/)[1].trim()
const db = new PrismaClient()
const projectId = process.argv[2]
const jobId = process.argv[3]
try {
  const j = jobId
    ? await db.job.findFirst({ where: { id: jobId }, include: { steps: { orderBy: { stepNo: "asc" } } } })
    : await db.job.findFirst({
        where: { jobType: "research", projectId },
        orderBy: { createdAt: "desc" },
        include: { steps: { orderBy: { stepNo: "asc" } } },
      })
  if (!j) {
    console.log("NO_JOB")
  } else {
    const steps = j.steps.map((s) => `${s.name}[${s.status}]`).join(" → ")
    console.log(`${j.id.slice(0, 8)} ${j.status} :: ${steps || "(chưa có step)"}`)
    if (j.cronRunId) console.log(`  note: ${j.cronRunId.slice(0, 300)}`)
  }
  await db.$disconnect()
} catch (e) {
  console.error("ERR", e.message)
  process.exit(1)
}
