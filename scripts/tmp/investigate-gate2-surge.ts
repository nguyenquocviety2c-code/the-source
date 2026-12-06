// Điều tra Cổng 2 tăng 2→12: timeline article pending_gate2 + GateDecision
// + Job (đặc biệt cronRunId) + AgentRun trong 48h qua.
import { db } from "../../src/lib/db"

const since = new Date(Date.now() - 48 * 3600e3)

console.log("=== 1. ARTICLE status=pending_gate2 (đang chờ Cổng 2) ===")
const pending = await db.article.findMany({
  where: { status: "pending_gate2", lang: "en" },
  orderBy: { createdAt: "asc" },
  select: { id: true, title: true, slug: true, projectId: true, createdAt: true, updatedAt: true, wordCount: true, writtenById: true },
})
for (const a of pending) {
  console.log(`- [${a.createdAt.toISOString()}] ${a.title}`)
  console.log(`    slug=${a.slug} projectId=${a.projectId ?? "-"} words=${a.wordCount ?? "?"} updated=${a.updatedAt.toISOString()}`)
}
console.log(`Tổng pending_gate2 (EN): ${pending.length}`)

console.log("\n=== 2. GATEDECISION gate=2 pending (mới nhất theo entity) ===")
const g2 = await db.gateDecision.findMany({
  where: { gate: 2, decision: "pending" },
  orderBy: { createdAt: "desc" },
  select: { entityId: true, createdAt: true, note: true },
})
console.log(`Số hàng pending gate2: ${g2.length}`)
for (const g of g2.slice(0, 20)) {
  const art = pending.find((p) => p.id === g.entityId)
  console.log(`- entity=${g.entityId.slice(0, 8)} createdAt=${g.createdAt.toISOString()} ${art ? "KHỚP article" : "KHÔNG khớp article chờ"}`)
}

console.log("\n=== 3. JOB 48h qua (cronRunId != null = do cron tạo) ===")
const jobs = await db.job.findMany({
  where: { createdAt: { gte: since } },
  orderBy: { createdAt: "asc" },
  select: { id: true, jobType: true, status: true, createdAt: true, cronRunId: true, projectId: true, finishedAt: true },
})
for (const j of jobs) {
  console.log(`- [${j.createdAt.toISOString()}] ${j.jobType} ${j.status} cronRunId=${j.cronRunId ?? "-"} project=${j.projectId ?? "-"} finished=${j.finishedAt?.toISOString() ?? "-"}`)
}
console.log(`Tổng job 48h: ${jobs.length}`)

console.log("\n=== 4. AGENTRUN 48h qua ===")
const runs = await db.agentRun.findMany({
  where: { createdAt: { gte: since } },
  orderBy: { createdAt: "asc" },
  select: { id: true, agentRole: true, action: true, resultSummary: true, createdAt: true, projectId: true },
})
for (const r of runs) {
  console.log(`- [${r.createdAt.toISOString()}] ${r.agentRole} :: ${r.action} :: ${(r.resultSummary ?? "").slice(0, 140)}`)
}
console.log(`Tổng agentRun 48h: ${runs.length}`)

console.log("\n=== 5. MỐC KẾT LUẬN: các bài đổi sang pending_gate2 trong 48h (updatedAt gần đây) ===")
const recentFlow = await db.article.findMany({
  where: { status: { in: ["pending_gate2", "approved", "scheduled", "published"] }, updatedAt: { gte: since }, lang: "en" },
  orderBy: { updatedAt: "asc" },
  select: { title: true, slug: true, status: true, updatedAt: true, createdAt: true },
})
for (const a of recentFlow) {
  console.log(`- ${a.updatedAt.toISOString()} → ${a.status} :: ${a.title} (tạo ${a.createdAt.toISOString()})`)
}
process.exit(0)
