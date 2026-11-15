import { db } from "@/lib/db"
async function main() {
  const arts = await db.article.findMany({ where: { lang: "en", parentArticleId: null, status: "published" }, select: { title: true, contentMd: true } })
  for (const a of arts) {
    const tail = a.contentMd.slice(-1400)
    console.log("########", a.title.slice(0, 60))
    console.log(tail.replace(/\n{3,}/g, "\n\n").slice(-1100))
    console.log()
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
