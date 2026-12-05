// Dump claimText + nguồn của các citation bị cảnh báo cosine yếu
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const TARGETS: Array<[string, number[]]> = [
  ["2c7dbc00-7b7a-4170-83bc-548b40e2858a", [3, 7]], // Proposition-Level
  ["69326344-0556-4425-9f08-4815df9e5a62", [3, 6, 7]], // Semantic Caching
  ["0f33c023-6905-421f-ad76-0c95da2db338", [3, 4, 7]], // Custom RAG
  ["1c0de9d6-6fa1-4580-9721-880d267730d5", [1]], // SiReRAG
]

async function main() {
  for (const [aid, nos] of TARGETS) {
    const a = await db.article.findUnique({ where: { id: aid }, select: { title: true } })
    console.log("\n##########", a?.title.slice(0, 65))
    const links = await db.articleSource.findMany({
      where: { articleId: aid, citationNo: { in: nos } },
      include: { source: true },
      orderBy: { citationNo: "asc" },
    })
    for (const l of links) {
      const s = l.source
      console.log(`\n  [${l.citationNo}] claimText (${(l.claimText ?? "").length} ký tự):`)
      console.log(`    "${(l.claimText ?? "").slice(0, 400)}"`)
      console.log(`  nguồn: ${s.title.slice(0, 80)}`)
      console.log(`    venue: ${s.venue ?? "(trống)"} | abstract: ${(s.abstract ?? "").length} ký tự`)
      console.log(`    abstract đầu: "${(s.abstract ?? "").slice(0, 200)}"`)
    }
  }
  await db.$disconnect()
}
main()
