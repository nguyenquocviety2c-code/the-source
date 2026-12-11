// ĐỢT 1a — Dump toàn văn 9 bài chương 4 "Retrieval Units & Contextual Embeddings"
// Body (bỏ Research Appendix) + Research Appendix + mục References nguyên bản cuối mỗi bài
// (nơi chứa tên nguồn thật). Kết quả: c4-bodies.txt / c4-appendices.txt / c4-refs.txt
import { PrismaClient } from "@prisma/client"
import { writeFileSync } from "node:fs"

async function main() {
  const db = new PrismaClient()
  const chId = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555" // Retrieval Units & Contextual Embeddings
  const arts = await db.article.findMany({
    where: { chapterId: chId, parentArticleId: null, status: { not: "rejected" } },
    orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
    select: { title: true, slug: true, contentMd: true, wordCount: true },
  })
  let bodies = "", appx = "", refs = ""
  for (const a of arts) {
    const md = a.contentMd ?? ""
    const mApx = md.match(/^##\s*Research Appendix\s*$/im)
    const mRef = md.match(/^##\s*References\s*$/im)
    const cutApx = mApx ? md.indexOf(mApx[0]) : md.length
    const cutRef = mRef && mRef.index! < cutApx ? mRef.index! : cutApx
    bodies += `\n\n@@@@ ARTICLE: ${a.title}\n@@@@ SLUG: ${a.slug}\n${md.slice(0, cutRef).trim()}\n`
    if (mRef && mRef.index! < cutApx) {
      refs += `\n\n@@@@ ARTICLE: ${a.title}\n${md.slice(mRef.index!, cutApx).trim()}\n`
    }
    if (mApx) appx += `\n\n@@@@ ARTICLE: ${a.title}\n${md.slice(cutApx).trim()}\n`
    console.log(`• ${a.title.slice(0, 62)} — words ${a.wordCount ?? "?"} | ${md.length} chars | refs ${mRef ? "yes" : "no"} | appx ${mApx ? "yes" : "no"}`)
  }
  writeFileSync("scripts/tmp/c4-bodies.txt", bodies)
  writeFileSync("scripts/tmp/c4-appendices.txt", appx)
  writeFileSync("scripts/tmp/c4-refs.txt", refs)
  console.log("bodies:", bodies.length, "| appx:", appx.length, "| refs:", refs.length, "chars")
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
