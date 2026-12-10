// KHẢO SÁT CHƯƠNG 2 "Query Transformation — Fixing the Input"
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const chapters = await db.chapter.findMany({ where: { bookId: BOOK, order: 1 }, select: { id: true, title: true, order: true } })
console.log("CH2:", JSON.stringify(chapters))
const chId = chapters[0].id
const arts = await db.article.findMany({
  where: { chapterId: chId, parentArticleId: null, status: { not: "rejected" } },
  orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
  select: { id: true, title: true, slug: true, status: true, wordCount: true, contentMd: true,
    sources: { select: { citationNo: true, claimText: true, source: { select: { id: true, title: true, venue: true, pubDate: true, doi: true } } } } },
})
console.log("=== BÀI CHƯƠNG 2:", arts.length)
for (const a of arts) {
  const md = a.contentMd ?? ""
  const appx = md.search(/^##\s*Research Appendix\s*$/im)
  console.log(`\n--- ${a.title}`)
  console.log(`  slug: ${a.slug} | status: ${a.status} | words: ${a.wordCount} | appendixAt: ${appx}/${md.length}`)
  for (const s of a.sources) console.log(`  [${s.citationNo}] ${s.source.title.slice(0, 85)} | ${s.source.venue?.slice(0, 40) ?? "?"} | doi: ${s.source.doi ?? "—"}`)
}
await db.$disconnect()
main().catch(console.error)
async function main() {}
