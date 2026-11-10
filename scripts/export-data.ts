// THE SOURCE — Export dữ liệu SQLite → JSON (bước di chuyển lên Supabase Postgres)
// Chạy: bun run scripts/export-data.ts  (khi DATABASE_URL còn trỏ SQLite)
import { PrismaClient } from "@prisma/client"
import fs from "fs/promises"

const db = new PrismaClient()

async function main() {
  const data = {
    profiles: await db.profile.findMany(),
    projects: await db.project.findMany(),
    sources: await db.source.findMany(),
    articleSources: await db.articleSource.findMany(),
    graphNodes: await db.graphNode.findMany(),
    graphEdges: await db.graphEdge.findMany(),
    articles: await db.article.findMany(),
    reviews: await db.review.findMany(),
    gateDecisions: await db.gateDecision.findMany(),
    jobs: await db.job.findMany(),
    jobSteps: await db.jobStep.findMany(),
    publishSchedules: await db.publishSchedule.findMany(),
    agentRuns: await db.agentRun.findMany(),
    skills: await db.skill.findMany(),
    styleGuides: await db.styleGuide.findMany(),
    ingestionQueries: await db.ingestionQuery.findMany(),
    articleMetrics: await db.articleMetric.findMany(),
    mediaAssets: await db.mediaAsset.findMany(),
  }
  const out = "/home/z/my-project/db/migration-backup.json"
  await fs.writeFile(out, JSON.stringify(data), "utf-8")
  let total = 0
  for (const [k, v] of Object.entries(data)) {
    const n = (v as unknown[]).length
    total += n
    console.log(`${k}: ${n}`)
  }
  console.log(`TOTAL: ${total} rows → ${out}`)
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
