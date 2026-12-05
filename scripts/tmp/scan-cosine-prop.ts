// Quét cosine claim ↔ từng nguồn hiện có của bài Proposition-Level để chọn mapping tốt nhất cho [7]
import { embedOne, cosine } from "../../src/lib/embed"
import { db } from "../../src/lib/db"

const AID = "2c7dbc00-7b7a-4170-83bc-548b40e2858a"
const CLAIM =
  "In fields like medicine, legal reasoning, and scientific research, the accuracy of individual propositions can directly impact outcomes"

async function main() {
  const links = await db.articleSource.findMany({
    where: { articleId: AID },
    include: { source: true },
  })
  const cv = await embedOne(CLAIM, "query")
  const scored: Array<{ no: number; title: string; c: number }> = []
  for (const l of links) {
    const sv = await embedOne(
      `${l.source.title} — ${l.source.venue || ""}\n${(l.source.abstract ?? "").slice(0, 500)}`,
      "passage",
    )
    scored.push({ no: l.citationNo, title: l.source.title, c: Math.round(cosine(cv, sv) * 100) / 100 })
  }
  scored.sort((a, b) => b.c - a.c)
  for (const s of scored) console.log(`[${s.no}] ${s.c.toFixed(2)} — ${s.title.slice(0, 70)}`)
  await db.$disconnect()
}
main()
