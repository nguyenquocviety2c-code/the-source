// Chi tiết job research dài + project RAGS + cron slot check
import { db } from "../../src/lib/db"

const jobs = await db.job.findMany({
  where: { createdAt: { gte: new Date("2026-12-05T08:00:00Z") } },
  orderBy: { createdAt: "asc" },
  include: { steps: { orderBy: { stepNo: "asc" } } },
})
for (const j of jobs) {
  console.log(`\n### JOB ${j.jobType} [${j.createdAt.toISOString()} → ${j.finishedAt?.toISOString() ?? "chưa xong"}] status=${j.status}`)
  console.log(`  cronRunId(result): ${(j.cronRunId ?? "").slice(0, 300)}`)
  for (const s of j.steps.slice(0, 40)) {
    console.log(`  - step${s.stepNo} ${s.name} [${s.status}] key=${s.idempotentKey} started=${s.startedAt?.toISOString() ?? "-"} finished=${s.finishedAt?.toISOString() ?? "-"} err=${s.error?.slice(0, 80) ?? "-"}`)
  }
}

console.log("\n\n=== PROJECT có code RAGS-* ===")
const projects = await db.project.findMany({
  where: { code: { contains: "RAGS" } },
  select: { id: true, code: true, title: true, status: true, createdAt: true, updatedAt: true },
  orderBy: { code: "asc" },
})
for (const p of projects) {
  console.log(`- ${p.code} [${p.status}] ${p.title} | id=${p.id} tạo=${p.createdAt.toISOString()} cập nhật=${p.updatedAt.toISOString()}`)
}

console.log("\n=== PROJECT của 12 bài pending_gate2 ===")
const pending = await db.article.findMany({
  where: { status: "pending_gate2", lang: "en" },
  select: { projectId: true, title: true },
})
const pid = [...new Set(pending.map((p) => p.projectId).filter(Boolean))] as string[]
const proj = await db.project.findMany({
  where: { id: { in: pid } },
  select: { id: true, code: true, title: true, status: true, createdAt: true, updatedAt: true, charter: true },
})
for (const p of proj) {
  console.log(`- ${p.code} [${p.status}] "${(p.title ?? "").slice(0, 80)}" tạo=${p.createdAt.toISOString()} cập nhật=${p.updatedAt.toISOString()}`)
  if (p.charter) {
    const ch = p.charter as Record<string, unknown>
    console.log(`    charter keys: ${Object.keys(ch).join(",")}`)
  }
}
process.exit(0)
