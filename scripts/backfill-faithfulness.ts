// K3 BACKFILL (04/12) — tính lại tóm tắt kiểm định cơ khí (article.settings.factcheck)
// cho các bài đang chờ Cổng 2 chạy TRƯỚC 04/12 (chưa có tóm tắt). Dùng đúng hàm
// factCheckArticle của pipeline (cơ khí: DOI sống · rút hồi · cosine).
// Chạy: env -u DATABASE_URL bun scripts/backfill-faithfulness.ts
import { PrismaClient } from "@prisma/client"
import { factCheckArticle } from "../src/lib/agents/factcheck"

const db = new PrismaClient()
const arts = await db.article.findMany({
  where: { status: "pending_gate2", parentArticleId: null },
  select: { id: true, title: true },
})
console.log(`bài chờ Cổng 2 cần backfill: ${arts.length}`)
for (const a of arts) {
  const fc = await factCheckArticle(a.id)
  console.log(`- "${a.title}": ${fc.checks.length} claim · ${fc.failed} fail · ${fc.warn} warn`)
}
await db.$disconnect()
