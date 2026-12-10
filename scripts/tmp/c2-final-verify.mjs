import { PrismaClient } from "@prisma/client"
import { marked } from "marked"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH2 = "a558759c-d86b-44e0-88d2-3e1d21184537"

// 1) outline API logic: chương có body → 1 mục "Full chapter text"
const chapters = await db.chapter.findMany({ where: { bookId: BOOK }, orderBy: { order: "asc" }, select: { id: true, title: true } })
const sections = await db.bookSection.findMany({ where: { bookId: BOOK }, select: { key: true, contentMd: true } })
const map = new Map(sections.map(s => [s.key, s.contentMd]))
for (const ch of chapters) {
  const body = map.get(`body:${ch.id}`) ?? ""
  console.log(`ch"${ch.title.slice(0, 40)}" → body:`, body ? (body.match(/\S+/g) || []).length + " từ" : "CHƯA BIÊN TẬP")
}

// 2) khối ch2 của References/Appendix: nhãn [32]-[45] đúng nguồn
const refs = map.get("references")
const refs2 = refs.split("## Chapter 2")[1]
const refsPairs = [...refs2.matchAll(/^\[(\d+)\] (.+?) —/gm)].map(m => [Number(m[1]), m[2].slice(0, 40)])
console.log("refs ch2 entries:", refsPairs.length)
const appx = map.get("appendix")
const appx2 = appx.split("## Chapter 2")[1]
const appxPairs = [...appx2.matchAll(/\*\*\[(\d+)\] (.+?)[.:]/g)].map(m => [Number(m[1]), m[2].slice(0, 40)])
console.log("appx ch2 annotations:", appxPairs.length)
// khớp tiêu đề refs ↔ appx theo số
let mismatch = 0
for (const [n, t] of appxPairs) {
  const ref = refsPairs.find(r => r[0] === n)
  if (!ref) { console.log("THIẾU ref", n); mismatch++; continue }
  if (!ref[1].toLowerCase().startsWith(t.toLowerCase().slice(0, 20))) { console.log(`KHÔNG KHỚP [${n}]: ref="${ref[1]}" vs appx="${t}"`); mismatch++ }
}
console.log(mismatch === 0 ? "✓ 14 chú giải khớp 14 mục References" : `✗ ${mismatch} chỗ lệch`)

// 3) trích dẫn body đều có trong References
const body = map.get(`body:${CH2}`)
const bodyNums = [...new Set([...body.matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap(m => m[1].split(", ").map(Number)))]
const refNums = new Set([...refs.matchAll(/^\[(\d+)\]/gm)].map(m => +m[1]))
const dangling = bodyNums.filter(n => !refNums.has(n))
console.log("body cites:", bodyNums.length, "| thiếu trong References:", dangling.length ? dangling.join(",") : "không")

// 4) render cả 4 mục lưu trong BookSection
for (const k of ["preface", "references", "appendix", `body:${CH2}`]) {
  const html = marked.parse(map.get(k), { async: false, gfm: true, breaks: false })
  console.log(`render ${k.slice(0, 20)}: paras=${(html.match(/<p>/g) || []).length} | placeholder=${/\{\{|undefined|NaN/.test(html) ? "CÓ!" : "sạch"}`)
}
await db.$disconnect()
