// CHẠY LẠI kiểm định cơ khí cho 4 bài bị cảnh báo — in chi tiết từng claim.
// Cơ khí 0-LLM (DOI Handle + Crossref + cosine embed) — đúng cơ chế pipeline.
import { factCheckArticle } from "../../src/lib/agents/factcheck"
import { db } from "../../src/lib/db"

const IDS = [
  "2c7dbc00-7b7a-4170-83bc-548b40e2858a", // Proposition-Level Retrieval
  "69326344-0556-4425-9f08-4815df9e5a62", // Semantic Caching
  "0f33c023-6905-421f-ad76-0c95da2db338", // Custom RAG Pipelines
  "1c0de9d6-6fa1-4580-9721-880d267730d5", // SiReRAG
]

async function main() {
  for (const aid of IDS) {
    const a = await db.article.findUnique({ where: { id: aid }, select: { title: true } })
    console.log("\n##########", a?.title.slice(0, 70))
    const fc = await factCheckArticle(aid)
    console.log(`  kết quả: ${fc.failed} LỖI · ${fc.warned} cảnh báo · pass ${fc.checks.length - fc.failed - fc.warned}/${fc.checks.length}`)
    for (const c of fc.checks) {
      if (c.status === "pass") continue
      console.log(`  ${c.status === "warn" ? "⚠️" : "✗"} [${c.citationNo}] ${c.note ?? ""}`)
      console.log(`     nguồn: ${c.sourceTitle.slice(0, 85)}`)
      console.log(`     doi: ${c.doi ?? "(không có DOI)"}`)
    }
  }
  await db.$disconnect()
}
main()
