import { db } from "@/lib/db"
async function main() {
  const a = await db.article.findFirst({ where: { lang: "en", parentArticleId: null, status: "published" }, orderBy: { createdAt: "desc" }, select: { title: true, contentMd: true } })
  if (!a) return console.log("no article")
  const idx = a.contentMd.indexOf("## Research Appendix")
  const tail = a.contentMd.slice(idx)
  const qi = tail.search(/open research question|Open Question|Research Question/i)
  console.log("=== SECTION SAU DATASET (từ ký tự", qi, ") ===")
  console.log(tail.slice(Math.max(0, qi - 200), qi + 1200))
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
