import { PrismaClient } from "@prisma/client"
import { marked } from "marked"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH2 = "a558759c-d86b-44e0-88d2-3e1d21184537"

// 1) body: các số trích dẫn dùng (unique, sorted)
const body = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH2}` } } })
const cites = [...new Set([...body.contentMd.matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap(m => m[1].split(", ").map(Number)))].sort((a,b)=>a-b)
console.log("body citations:", cites.join(","))

// 2) references: 2 đề mục chương + đủ [1]..[45] không trùng
const refs = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
const heads = [...refs.contentMd.matchAll(/^## (.+)$/gm)].map(m=>m[1])
const refNums = [...refs.contentMd.matchAll(/^\[(\d+)\]/gm)].map(m=>+m[1])
const dup = refNums.filter((n,i)=>refNums.indexOf(n)!==i)
console.log("references headings:", JSON.stringify(heads))
console.log("references count:", refNums.length, "| dup:", dup.length ? dup.join(",") : "none", "| min-max:", Math.min(...refNums), "-", Math.max(...refNums))

// 3) appendix: 2 chương
const appx = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
const aheads = [...appx.contentMd.matchAll(/^## (.+)$/gm)].map(m=>m[1])
const aNums = [...new Set([...appx.contentMd.matchAll(/\*\*\[(\d+)\]/g)].map(m=>+m[1]))].sort((a,b)=>a-b)
console.log("appendix headings:", JSON.stringify(aheads))
console.log("appendix annotates:", aNums.join(","))

// 4) render check (marked, breaks:false như app)
for (const [k, md] of [["body:ch2", body.contentMd], ["references", refs.contentMd], ["appendix", appx.contentMd]]) {
  const html = marked.parse(md, { async: false, gfm: true, breaks: false })
  console.log(`render ${k}: paras=${(html.match(/<p>/g)||[]).length} h2=${(html.match(/<h2>/g)||[]).length} h3=${(html.match(/<h3>/g)||[]).length} noPlaceholder=${!/undefined|NaN|\{\{/.test(html)}`)
}
// 5) mỗi mục reference cách dòng trống?
const badRefs = refs.contentMd.split(/\n(?=\[\d+\])/).filter(e => !e.endsWith("\n") && !e.endsWith("."))
console.log("ref entries without blank separation:", badRefs.length)
await db.$disconnect()
