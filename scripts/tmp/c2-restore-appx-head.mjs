// Khôi phục heading + đoạn mở đầu khối "## Chapter 2" trong Appendix (bị rơi
// khi sắp xếp chú giải) rồi kiểm chứng cấu trúc 2 chương đủ như cũ.
import { PrismaClient } from "@prisma/client"
import { marked } from "marked"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const row = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
let md = row.contentMd

if (!md.includes("## Chapter 2")) {
  const intro = "This chapter followed the first intervention point in the pipeline — the query itself — through four moves: hypothetical-document generation, knowledge-graph rewriting, step-back abstraction, and decomposition. This appendix preserves the research foundation beneath that narrative: an annotated guide to the sources this chapter introduced into the book's bibliography, keyed to the numbered entries in the References section, followed by the datasets, metrics, and implementation parameters the underlying studies used. Sources this chapter shares with Chapter 1 are annotated there."
  const block = `## Chapter 2 — Query Transformation — Fixing the Input\n\n${intro}\n\n`
  md = md.replace("### Annotated sources", block + "### Annotated sources")
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: md } })
  console.log("đã khôi phục heading + intro chương 2")
}

// kiểm chứng tổng thể cả 3 mục
const appx = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
const heads = [...appx.contentMd.matchAll(/^## (.+)$/gm)].map(m => m[1])
const ch2Labels = [...appx.contentMd.split("## Chapter 2")[1].matchAll(/\*\*\[(\d+)\]/g)].map(m => +m[1])
const html = marked.parse(appx.contentMd, { async: false, gfm: true, breaks: false })
console.log("appendix headings:", JSON.stringify(heads))
console.log("appendix ch2 labels ascending:", JSON.stringify(ch2Labels) === JSON.stringify(Array.from({length:14},(_,i)=>32+i)) ? "OK" : "FAIL: " + ch2Labels.join(","))
console.log("appendix render: paras=", (html.match(/<p>/g) || []).length, "h2=", (html.match(/<h2>/g) || []).length, "h3=", (html.match(/<h3>/g) || []).length)
console.log("appendix words:", (appx.contentMd.match(/\S+/g) || []).length)
await db.$disconnect()
