// Xem nốt steps 40+ của job research + projects RAGS + so khớp 12 bài pending với project nào
import { db } from "../../src/lib/db"

const jobs = await db.job.findMany({
  where: { createdAt: { gte: new Date("2026-12-05T08:00:00Z") }, jobType: "research" },
  include: { steps: { orderBy: { stepNo: "asc" } } },
})
for (const j of jobs) {
  const steps = j.steps
  console.log(`### JOB research [${j.createdAt.toISOString()}] — ${steps.length} steps`)
  for (const s of steps.slice(40)) {
    console.log(`  - step${s.stepNo} ${s.name} [${s.status}] key=${s.idempotentKey} started=${s.startedAt?.toISOString() ?? "-"} err=${s.error?.slice(0, 60) ?? "-"}`)
  }
}

console.log("\n=== PROJECTS (select đúng fields) ===")
const projects = await db.project.findMany({
  where: { OR: [{ code: { contains: "RAGS" } }, { createdAt: { gte: new Date("2026-11-20") } }] },
  orderBy: { code: "asc" },
  select: { id: true, code: true, title: true, status: true, createdAt: true, updatedAt: true, charter: true },
  take: 60,
})
for (const p of projects) {
  const ch = p.charter as Record<string, unknown> | null
  const angle = ch && typeof ch.angle === "string" ? (ch.angle as string).slice(0, 100) : ch && typeof ch.researchQuestion === "string" ? (ch.researchQuestion as string).slice(0, 100) : ""
  console.log(`- ${p.code} [${p.status}] "${(p.title ?? "").slice(0, 70)}" tạo=${p.createdAt.toISOString().slice(0, 10)} cập nhật=${p.updatedAt.toISOString()}`)
  if (angle) console.log(`    charter: ${angle}`)
}
process.exit(0)
