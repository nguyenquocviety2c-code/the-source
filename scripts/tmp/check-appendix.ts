import { db } from "@/lib/db"
async function main() {
  const a = await db.article.findFirst({ where: { lang: "en", parentArticleId: null, status: "published" }, orderBy: { createdAt: "desc" }, select: { title: true, contentMd: true } })
  if (!a) return console.log("no article")
  const idx = a.contentMd.indexOf("## Research Appendix")
  console.log("TITLE:", a.title)
  console.log("=== APPENDIX ===")
  console.log(a.contentMd.slice(idx, idx + 1800))
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
