import { PrismaClient } from "@prisma/client"
const p = new PrismaClient()
try {
  const jobs = await p.job.findMany({
    where: { jobType: "ingest", createdAt: { gte: new Date("2026-11-11T21:00:00Z") } },
    orderBy: { createdAt: "asc" },
  })
  for (const j of jobs) {
    console.log("---")
    console.log("id:", j.id.slice(0, 8), "| created:", j.createdAt.toISOString(), "| status:", j.status, "| note dài:", (j.note || "").length)
    console.log("note 180 ký tự:", (j.note || "").slice(0, 180))
  }
  const steps = await p.jobStep.findMany({ where: { jobId: jobs[jobs.length - 1].id }, orderBy: { stepNo: "asc" } })
  console.log("=== steps job cuối:", steps.length)
  for (const s of steps) console.log(s.stepNo, s.name.slice(0, 60), "|", s.status, "| err:", (s.error || "").slice(0, 60))
} catch (e) { console.error("LỖI:", String(e?.message || e).slice(0, 300)) } finally { await p.$disconnect() }
