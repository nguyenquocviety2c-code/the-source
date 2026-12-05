// In chi tiết các claim đang bị cảnh báo của 1 bài
import { factCheckArticle } from "../../src/lib/agents/factcheck"
import { db } from "../../src/lib/db"

const aid = process.argv[3] ?? ""

async function main() {
  if (!aid) {
    console.log("cần articleId")
    return
  }
  const a = await db.article.findUnique({ where: { id: aid }, select: { title: true } })
  console.log("##########", a?.title.slice(0, 70))
  const fc = await factCheckArticle(aid)
  console.log(`${fc.failed} LỖI · ${fc.warned} cảnh báo / ${fc.checks.length} claims`)
  for (const c of fc.checks) {
    if (c.status === "pass") continue
    console.log(`  [${c.citationNo}] ${c.note} · cosine ${c.support}`)
    console.log(`     nguồn: ${c.sourceTitle.slice(0, 80)} | doi: ${c.doi ?? "(không)"}`)
  }
  // in claimText của các citation bị cảnh báo
  const nos = fc.checks.filter((c) => c.status !== "pass").map((c) => c.citationNo)
  if (nos.length) {
    const links = await db.articleSource.findMany({
      where: { articleId: aid, citationNo: { in: nos } },
      include: { source: true },
    })
    for (const l of links) {
      console.log(`  [${l.citationNo}] claim: "${(l.claimText ?? "").slice(0, 220)}"`)
    }
  }
  await db.$disconnect()
}
main()
