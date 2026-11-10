// THE SOURCE — Import JSON backup → Supabase Postgres (bước 2 di chuyển, BB 4.x)
// Chạy: bun run scripts/import-data.ts  (DATABASE_URL đã trỏ Postgres)
import { PrismaClient } from "@prisma/client"
import fs from "fs/promises"

const db = new PrismaClient()

// Trường DateTime từng model — ISO string → Date (Prisma client yêu cầu Date object)
const DATE_FIELDS: Record<string, string[]> = {
  profiles: [],
  projects: ["createdAt", "approvedAt", "archivedAt"],
  sources: ["pubDate", "ingestedAt", "retractionCheckedAt"],
  articleSources: [],
  graphNodes: ["createdAt"],
  graphEdges: [],
  articles: ["publishedAt", "createdAt", "updatedAt"],
  reviews: ["createdAt"],
  gateDecisions: ["decidedAt", "createdAt"],
  jobs: ["createdAt", "finishedAt"],
  jobSteps: ["startedAt", "finishedAt"],
  publishSchedules: ["plannedAt", "publishedAt", "createdAt"],
  agentRuns: ["createdAt"],
  skills: [],
  styleGuides: ["updatedAt"],
  ingestionQueries: ["lastRunAt"],
  articleMetrics: ["metricDate"],
  mediaAssets: ["createdAt"],
}

type Row = Record<string, unknown>

function fixDates(table: string, rows: Row[]): Row[] {
  const fields = DATE_FIELDS[table] ?? []
  return rows.map((r) => {
    const out = { ...r }
    for (const f of fields) if (typeof out[f] === "string") out[f] = new Date(out[f] as string)
    return out
  })
}

async function chunkedInsert(table: string, rows: Row[], size = 400) {
  if (!rows.length) return 0
  for (let i = 0; i < rows.length; i += size) {
    const slice = rows.slice(i, i + size)
    await (db as unknown as Record<string, { createMany: (a: { data: Row[] }) => Promise<number> }>)[table].createMany({ data: slice })
  }
  return rows.length
}

// Thứ tự FK: cha trước con
const ORDER: { table: string; prisma: string }[] = [
  { table: "profiles", prisma: "profile" },
  { table: "projects", prisma: "project" },
  { table: "agentRuns", prisma: "agentRun" },
  { table: "sources", prisma: "source" },
  { table: "articles", prisma: "article" },
  { table: "articleSources", prisma: "articleSource" },
  { table: "reviews", prisma: "review" },
  { table: "gateDecisions", prisma: "gateDecision" },
  { table: "jobs", prisma: "job" },
  { table: "jobSteps", prisma: "jobStep" },
  { table: "graphNodes", prisma: "graphNode" },
  { table: "graphEdges", prisma: "graphEdge" },
  { table: "publishSchedules", prisma: "publishSchedule" },
  { table: "skills", prisma: "skill" },
  { table: "styleGuides", prisma: "styleGuide" },
  { table: "ingestionQueries", prisma: "ingestionQuery" },
  { table: "articleMetrics", prisma: "articleMetric" },
  { table: "mediaAssets", prisma: "mediaAsset" },
]

async function main() {
  const raw = JSON.parse(await fs.readFile("/home/z/my-project/db/migration-backup.json", "utf-8")) as Record<string, Row[]>
  console.log("Bảng đã có trong Postgres trước khi import:")
  const existing = await db.source.count()
  console.log(`  sources hiện tại: ${existing}`)

  for (const { table, prisma } of ORDER) {
    const rows = fixDates(table, raw[table] ?? [])
    const n = await chunkedInsert(prisma, rows)
    if (n) console.log(`${prisma}: ${n}`)
  }

  console.log("\nKiểm đếm sau import:")
  const counts = {
    projects: await db.project.count(),
    sources: await db.source.count(),
    graphNodes: await db.graphNode.count(),
    graphEdges: await db.graphEdge.count(),
    articles: await db.article.count(),
    reviews: await db.review.count(),
    agentRuns: await db.agentRun.count(),
    jobSteps: await db.jobStep.count(),
    publishSchedules: await db.publishSchedule.count(),
    ingestionQueries: await db.ingestionQuery.count(),
    articleMetrics: await db.articleMetric.count(),
  }
  console.table(counts)
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
