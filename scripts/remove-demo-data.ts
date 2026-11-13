// THE SOURCE — XOÁ DỮ LIỆU DEMO (BB 25.3): TB muốn app chỉ còn thông tin thật
// Seed (scripts/seed.ts) dựng 2 project demo để smoke-test pipeline:
//  - FLU-2026-10  : 2 bài "published" dry-run + 15 dòng metrics GIẢ (697 lượt xem giả)
//  - AUDIT-2026-10: bài "scheduled" + 2 lịch đăng — nội dung seed, không phải pipeline thật
// Giữ lại: CSS-2026-11 pilot (chờ Cổng 2 thật) + 4 charter thật CAUSAL/FAIR/LABOR/CSS-2026-12
// Nguồn (paper thật, kể cả 3 bài rút hồi thật) + graph node KHÔNG đụng — chỉ xoá entity demo.
// Chạy: bun scripts/remove-demo-data.ts
import { readFileSync } from "fs"

const envText = readFileSync(new URL("../.env", import.meta.url), "utf-8")
const m = envText.match(/^DATABASE_URL=(.*)$/m)
if (m) process.env.DATABASE_URL = m[1].trim()
const { db } = await import("../src/lib/db")

const DEMO_CODES = ["FLU-2026-10", "AUDIT-2026-10"]

async function main() {
  const projects = await db.project.findMany({ where: { code: { in: DEMO_CODES } } })
  if (projects.length === 0) {
    console.log("Không tìm thấy project demo nào — không có gì để xoá.")
    await db.$disconnect()
    return
  }
  const projectIds = projects.map((p) => p.id)
  const articles = await db.article.findMany({ where: { projectId: { in: projectIds } } })
  const articleIds = articles.map((a) => a.id)

  // agent run ids: writer runs (writtenById) + reviewer runs (reviews.reviewerRunId) + runs gắn project demo
  const reviews = articleIds.length ? await db.review.findMany({ where: { articleId: { in: articleIds } } }) : []
  const runIds = new Set<string>()
  for (const a of articles) if (a.writtenById) runIds.add(a.writtenById)
  for (const r of reviews) if (r.reviewerRunId) runIds.add(r.reviewerRunId)
  const projectRuns = await db.agentRun.findMany({ where: { projectId: { in: projectIds } }, select: { id: true } })
  for (const r of projectRuns) runIds.add(r.id)

  let deleted = { reviews: 0, metrics: 0, schedules: 0, articleSources: 0, articles: 0, gateDecisions: 0, agentRuns: 0, projects: 0 }

  if (articleIds.length) {
    deleted.reviews = await db.review.deleteMany({ where: { articleId: { in: articleIds } } })
    deleted.metrics = await db.articleMetric.deleteMany({ where: { articleId: { in: articleIds } } })
    deleted.schedules = await db.publishSchedule.deleteMany({ where: { articleId: { in: articleIds } } })
    deleted.articleSources = await db.articleSource.deleteMany({ where: { articleId: { in: articleIds } } })
  }
  // bản dịch VN có parentArticleId trỏ bài EN — article.delete cascade parentArticle? relation onDelete: SetNull
  // → xoá bài gốc trước để bản dịch không mồ côi: xoá hết cả 2 theo projectId rồi (đã gồm cả bản dịch)
  deleted.articles = await db.article.deleteMany({ where: { id: { in: articleIds } } })
  deleted.gateDecisions = await db.gateDecision.deleteMany({
    where: { OR: [{ entityId: { in: projectIds } }, { entityId: { in: articleIds } }] },
  })
  deleted.agentRuns = await db.agentRun.deleteMany({ where: { id: { in: [...runIds] } } })
  deleted.projects = await db.project.deleteMany({ where: { id: { in: projectIds } } })

  console.log("Đã xoá demo:", JSON.stringify(deleted, null, 2))
  console.log("Projects:", projects.map((p) => p.code).join(", "))

  // báo cáo trạng thái còn lại
  const rest = {
    projects: await db.project.count(),
    articles: await db.article.count(),
    metrics: await db.articleMetric.count(),
    schedules: await db.publishSchedule.count(),
    sources: await db.source.count(),
  }
  console.log("Còn lại (thật):", JSON.stringify(rest))
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
