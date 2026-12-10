// Dump toàn văn 5 bài chương 2 (bỏ Research Appendix) + 5 Research Appendix
import { PrismaClient } from "@prisma/client"
import { writeFileSync } from "node:fs"

async function main() {
  const db = new PrismaClient()
  const chId = "a558759c-d86b-44e0-88d2-3e1d21184537"
  const arts = await db.article.findMany({
    where: { chapterId: chId, parentArticleId: null, status: { not: "rejected" } },
    orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
    select: { title: true, slug: true, contentMd: true },
  })
  let bodies = "", appx = ""
  for (const a of arts) {
    const md = a.contentMd ?? ""
    const m = md.match(/^##\s*Research Appendix\s*$/im)
    const cut = m ? md.indexOf(m[0]) : md.length
    bodies += `\n\n@@@@ ARTICLE: ${a.title}\n@@@@ SLUG: ${a.slug}\n${md.slice(0, cut).trim()}\n`
    if (m) appx += `\n\n@@@@ ARTICLE: ${a.title}\n${md.slice(cut).trim()}\n`
  }
  writeFileSync("scripts/tmp/c2-bodies.txt", bodies)
  writeFileSync("scripts/tmp/c2-appendices.txt", appx)
  console.log("bodies:", bodies.length, "chars | appendices:", appx.length, "chars")
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
