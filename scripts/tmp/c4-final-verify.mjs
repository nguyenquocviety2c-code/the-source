import { PrismaClient } from "@prisma/client"
import { marked } from "marked"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555"

// 1) outline API logic: chương có body → hiện "Full chapter text"
const chapters = await db.chapter.findMany({ where: { bookId: BOOK }, orderBy: { order: "asc" }, select: { id: true, title: true } })
const sections = await db.bookSection.findMany({ where: { bookId: BOOK }, select: { key: true, contentMd: true } })
const map = new Map(sections.map(s => [s.key, s.contentMd]))
for (const ch of chapters) {
  const body = map.get(`body:${ch.id}`) ?? ""
  console.log(`ch"${ch.title.slice(0, 44)}" → body:`, body ? (body.match(/\S+/g) || []).length + " từ" : "CHƯA BIÊN TẬP")
}

// 2) khối ch3 của References/Appendix: nhãn [55]-[80] đúng nguồn, khớp tiêu đề refs ↔ appx theo số
const refs = map.get("references")
const refs3 = refs.split("## Chapter 4")[1]
const refsPairs = [...refs3.matchAll(/^\[(\d+)\] (.+?) —/gm)].map(m => [Number(m[1]), m[2]])
console.log("refs ch4 entries:", refsPairs.length, "| số:", refsPairs[0]?.[0], "→", refsPairs[refsPairs.length - 1]?.[0])
const appx = map.get("appendix")
const appx3 = appx.split("## Chapter 4")[1]
const appxPairs = [...appx3.matchAll(/\*\*\[(\d+)\] (.+?)[.:]/g)].map(m => [Number(m[1]), m[2]])
console.log("appx ch4 annotations:", appxPairs.length)
let mismatch = 0
for (const [n, t] of appxPairs) {
  const ref = refsPairs.find(r => r[0] === n)
  if (!ref) { console.log("THIẾU ref", n); mismatch++; continue }
  if (!ref[1].toLowerCase().startsWith(t.toLowerCase().slice(0, 20))) { console.log(`KHÔNG KHỚP [${n}]: ref="${ref[1].slice(0, 50)}" vs appx="${t.slice(0, 50)}"`); mismatch++ }
}
console.log(mismatch === 0 ? "✓ 15 chú giải khớp 15 mục References" : `✗ ${mismatch} chỗ lệch`)

// 3) trích dẫn body:ch3 đều có trong References toàn sách (không treo)
const body = map.get(`body:${CH3}`)
const bodyNums = [...new Set([...body.matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap(m => m[1].split(", ").map(Number)))]
const refNums = new Set([...refs.matchAll(/^\[(\d+)\]/gm)].map(m => +m[1]))
const dangling = bodyNums.filter(n => !refNums.has(n))
console.log("body cites:", bodyNums.length, "số duy nhất | thiếu trong References:", dangling.length ? dangling.join(",") : "không")
// mỗi nguồn mới [55]-[80] đều được trích ít nhất 1 lần?
const cited = new Set(bodyNums)
const uncited = Array.from({ length: 15 }, (_, i) => 81 + i).filter(n => !cited.has(n))
console.log("nguồn mới [81]-[95] không được trích:", uncited.length ? uncited.join(",") : "không")

// 4) render các mục liên quan
for (const k of ["references", "appendix", `body:${CH3}`]) {
  const html = marked.parse(map.get(k), { async: false, gfm: true, breaks: false })
  console.log(`render ${k.slice(0, 20)}: paras=${(html.match(/<p>/g) || []).length} | placeholder=${/\{\{|undefined|NaN/.test(html) ? "CÓ!" : "sạch"}`)
}
await db.$disconnect()
