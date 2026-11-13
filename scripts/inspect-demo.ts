// THE SOURCE — kiểm tra nhanh dữ liệu demo vs thật trước khi dọn (BB 25.3)
// Chạy: bun scripts/inspect-demo.ts
// Platform export DATABASE_URL=file:... (sqlite) đè .env — phải set lại postgres
// URL TẠI RUNTIME trước khi import PrismaClient (import tĩnh bị hoist).
import { readFileSync } from "fs"

const envText = readFileSync(new URL("../.env", import.meta.url), "utf-8")
const m = envText.match(/^DATABASE_URL=(.*)$/m)
if (m) process.env.DATABASE_URL = m[1].trim()
const { db } = await import("../src/lib/db")

async function main() {
  const projects = await db.project.findMany({ orderBy: { createdAt: "asc" } })
  console.log("=== PROJECTS ===")
  for (const p of projects) {
    console.log(`${p.code} | status=${p.status} | ${p.title}`)
  }
  console.log("\n=== ARTICLES ===")
  const articles = await db.article.findMany({ orderBy: { createdAt: "asc" } })
  for (const a of articles) {
    const proj = a.projectId ? projects.find((p) => p.id === a.projectId) : null
    console.log(
      `${a.title.slice(0, 60)} | lang=${a.lang} | status=${a.status} | project=${proj?.code ?? "none"} | parent=${a.parentArticleId ? "yes" : "no"} | words=${a.wordCount ?? "?"}`
    )
  }
  console.log("\n=== SCHEDULES ===")
  const scheds = await db.publishSchedule.findMany()
  for (const s of scheds) {
    const a = articles.find((x) => x.id === s.articleId)
    console.log(`${s.platform} | ${s.status} | planned=${s.plannedAt.toISOString().slice(0, 10)} | article=${a?.title.slice(0, 50) ?? s.articleId}`)
  }
  console.log("\n=== METRICS ===")
  const mets = await db.articleMetric.findMany()
  for (const m of mets) {
    const a = articles.find((x) => x.id === m.articleId)
    console.log(`${m.platform} | ${m.metricDate.toISOString().slice(0, 10)} | views=${m.views} | article=${a?.title.slice(0, 40) ?? "?"}`)
  }
  console.log("\n=== GATE DECISIONS (pending) ===")
  const pend = await db.gateDecision.findMany({ where: { decision: "pending" } })
  for (const g of pend) {
    const proj = projects.find((p) => p.id === g.entityId)
    const art = articles.find((a) => a.id === g.entityId)
    console.log(`gate=${g.gate} | entity=${proj?.code ?? art?.title.slice(0, 40) ?? g.entityId}`)
  }
  console.log("\n=== AGENT RUNS (last 10) ===")
  const runs = await db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 10 })
  for (const r of runs) {
    console.log(`${r.agentRole} | ${r.action} | ${r.createdAt.toISOString().slice(0, 16)}`)
  }
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
