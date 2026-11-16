// LIỆT KÊ bài pending_gate2 + lượt enrich gần nhất + điểm review hiện có.
// Chạy: (unset DATABASE_URL; bun scripts/list-gate2.ts)
import { db } from "../src/lib/db"

const arts = await db.article.findMany({
  where: { status: "pending_gate2" },
  select: { id: true, slug: true, title: true, wordCount: true, updatedAt: true },
  orderBy: { updatedAt: "asc" },
})
console.log(`pending_gate2: ${arts.length} bài\n`)
for (const a of arts) {
  const steps = await db.jobStep.findMany({
    where: { idempotentKey: { startsWith: `enrich:${a.id}:` } },
    select: { idempotentKey: true, status: true },
    orderBy: { startedAt: "asc" },
  })
  const rv = await db.review.findMany({
    where: { articleId: a.id },
    select: { reviewer: true, total: true, createdAt: true },
    orderBy: { reviewer: "asc" },
  })
  const enriched = steps.length > 0 ? `ĐÃ ENRICH (${steps.length} bước)` : "chưa enrich"
  const scores = rv.length
    ? rv.map((r) => `${r.reviewer}:${r.total}`).join(" ") + ` @ ${rv[0].createdAt.toISOString().slice(0, 10)}`
    : "KHÔNG CÓ ĐIỂM"
  console.log(`· ${a.id}`)
  console.log(`  ${a.title.slice(0, 70)}`)
  console.log(`  ${enriched} | ${a.wordCount ?? "?"} từ | điểm: ${scores}`)
}
process.exit(0)
