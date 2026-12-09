// Dump 5 bài chương 1 (contentMd EN + sources) ra file để biên tập
import { db } from "../../src/lib/db"
import { writeFileSync } from "node:fs"

const CH1_ID = "e34477c1-4c33-474f-83f1-84854b8bf911" // The RAG Evolution Map
const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"

async function main() {
  const arts = await db.article.findMany({
    where: { chapterId: CH1_ID, parentArticleId: null, status: { not: "rejected" } },
    orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
    include: { sources: { include: { source: true } } },
  })
  let out = ""
  for (const a of arts) {
    out += `\n\n${"=".repeat(100)}\nARTICLE: ${a.title}\nID ${a.id} · status ${a.status} · wordCount ${a.wordCount} · createdAt ${a.createdAt.toISOString()}\n${"=".repeat(100)}\n\n`
    out += a.contentMd ?? "(empty)"
    out += `\n\n---- SOURCES (${a.sources.length}) ----\n`
    const srcs = [...a.sources].sort((x, y) => x.citationNo - y.citationNo)
    for (const s of srcs) {
      out += `[${s.citationNo}] ${s.source.title} | ${s.source.venue ?? "-"} | ${s.source.pubDate?.getUTCFullYear() ?? "-"} | doi:${s.source.doi ?? "-"} | trust ${s.source.trustScore ?? "-"} | ${s.source.sourceKind}${s.source.retracted ? " | RETRACTED" : ""}\n`
      if (s.claimText) out += `      claim: ${s.claimText}\n`
    }
  }
  writeFileSync("/tmp/ch1-articles-dump.md", out)

  const pre = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK_ID, key: "preface" } } })
  writeFileSync("/tmp/preface-dump.md", pre?.contentMd ?? "(none)")
  console.log(`Dumped ${arts.length} articles (${out.length} chars) + preface`)
}

main().catch((e: unknown) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
