// Kiểm định cơ khí 12 bài pending: settings.factcheck + ArticleSource claims
import { db } from "../../src/lib/db"

const pending = await db.article.findMany({
  where: { status: "pending_gate2", lang: "en" },
  orderBy: { createdAt: "asc" },
  select: { id: true, title: true, slug: true, createdAt: true, wordCount: true, settings: true, appendix: true },
})
for (const a of pending) {
  const st = a.settings as Record<string, unknown> | null
  const fc = (st?.factcheck ?? null) as Record<string, unknown> | null
  const links = await db.articleSource.count({ where: { articleId: a.id } })
  console.log(`\n■ "${a.title.slice(0, 70)}" (${a.wordCount} từ, ${links} trích dẫn)`)
  if (fc) {
    console.log(`  factcheck @ ${String(fc.at).slice(0, 16)}: claims=${fc.claims} pass=${fc.pass} warn=${fc.warn} fail=${fc.fail} avgSupport=${fc.avgSupport ?? "null"}`)
  } else {
    console.log(`  factcheck: (KHÔNG CÓ tóm tắt trong settings)`)
  }
  if (st) console.log(`  settings keys: ${Object.keys(st).join(", ")}`)
}
process.exit(0)
