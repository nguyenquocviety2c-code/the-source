// CHẠY LẠI kiểm định cơ khí 4 bài pending_gate2 còn cảnh báo — in chi tiết từng claim bị cảnh báo.
// Cơ khí 0-LLM (DOI Handle + Crossref + cosine embed) — đúng cơ chế pipeline.
import { factCheckArticle } from "../../src/lib/agents/factcheck"
import { db } from "../../src/lib/db"

const IDS = [
  ["1ca2e6fa-90b8-4a76-9e98-d114275fab1a", "17 Corpus Poisoning"],
  ["0e52acd8-8c9c-43de-92dd-d972a97db8da", "16 Golden Set"],
  ["34862933-5425-47e4-a231-34703c784f0d", "15 Regression Testing"],
  ["7346a033-f514-43bb-87b6-4da52336445f", "RAGS-11 Chunk-Based"],
]

for (const [aid, tag] of IDS) {
  const a = await db.article.findUnique({ where: { id: aid }, select: { title: true } })
  console.log(`\n########## ${tag} — ${a?.title.slice(0, 70)}`)
  const fc = await factCheckArticle(aid)
  console.log(`  kết quả: ${fc.failed} LỖI · ${fc.warned} cảnh báo · pass ${fc.checks.length - fc.failed - fc.warned}/${fc.checks.length}`)
  for (const c of fc.checks) {
    if (c.status === "pass") continue
    // in thêm claimText để biết cảnh báo thuộc claim nào
    const link = await db.articleSource.findFirst({ where: { articleId: aid, citationNo: c.citationNo } })
    console.log(`  ${c.status === "warn" ? "⚠️" : "✗"} [${c.citationNo}] ${c.note ?? ""} · cosine ${c.support}`)
    console.log(`     nguồn: ${c.sourceTitle.slice(0, 85)}`)
    console.log(`     doi: ${c.doi ?? "(không có DOI)"}`)
    console.log(`     claim: ${(link?.claimText ?? "").slice(0, 220)}`)
  }
}
await db.$disconnect()
