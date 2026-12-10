// DỰNG LẠI TOÀN BỘ Appendix đúng cấu trúc 2 chương sau 2 lần sửa lệch:
//   ## Chapter 1 … [intro] ### Annotated sources [1]–[31] ### Datasets …
//   ## Chapter 2 … [intro] ### Annotated sources [32]–[45] ### Datasets …
// Neo tách bằng các heading; kiểm chứng chặt trước khi ghi.
import { PrismaClient } from "@prisma/client"
import { marked } from "marked"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const row = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
const md = row.contentMd

const ANN = "### Annotated sources"
const DS = "### Datasets and evaluation metrics"

// parts theo "### Annotated sources": [intros][ann1+ds1][ann2+ds2]
const parts = md.split(ANN)
if (parts.length !== 3) throw new Error("Số khối annotated != 2: " + parts.length)

// intros: parts[0] chứa cả 2 heading + 2 intro
const [ch1Part, ch2Rest] = parts[0].split("## Chapter 2")
const ch2Head = "## Chapter 2" + ch2Rest
const ch1IntroParas = ch1Part.split("## Chapter 1 — The RAG Evolution Map")[1].trim()
const ch2IntroParas = ch2Head.replace(/^## Chapter 2[^\n]*\n+/, "").trim()
if (!ch1IntroParas || !ch2IntroParas) throw new Error("Thiếu intro")

// ann1+ds1 / ann2+ds2
function splitAnnDs(segment) {
  const seg = segment.trim()
  const k = seg.indexOf(DS)
  if (k < 0) throw new Error("Thiếu datasets trong khối")
  const ann = seg.slice(0, k).trim()
  const ds = seg.slice(k + DS.length).trim()
  return { ann, ds }
}
const b1 = splitAnnDs(parts[1])
const b2 = splitAnnDs(parts[2])

const n1 = [...b1.ann.matchAll(/\*\*\[(\d+)\]/g)].map(m => +m[1])
const n2 = [...b2.ann.matchAll(/\*\*\[(\d+)\]/g)].map(m => +m[1])
const e1 = Array.from({ length: 31 }, (_, i) => i + 1)
const e2 = Array.from({ length: 14 }, (_, i) => 32 + i)
if (JSON.stringify(n1) !== JSON.stringify(e1)) throw new Error("Khối ann 1 sai dãy: " + n1.join(","))
if (JSON.stringify(n2) !== JSON.stringify(e2)) throw new Error("Khối ann 2 sai dãy: " + n2.join(","))

// dựng lại
const mdNew = [
  "## Chapter 1 — The RAG Evolution Map",
  ch1IntroParas,
  ANN,
  b1.ann,
  DS,
  b1.ds,
  "## Chapter 2 — Query Transformation — Fixing the Input",
  ch2IntroParas,
  ANN,
  b2.ann,
  DS,
  b2.ds,
].join("\n\n") + "\n"

// kiểm chứng bản dựng
const heads = [...mdNew.matchAll(/^## (.+)$/gm)].map(m => m[1])
const h3s = [...mdNew.matchAll(/^### (.+)$/gm)].map(m => m[1])
const html = marked.parse(mdNew, { async: false, gfm: true, breaks: false })
console.log("headings:", JSON.stringify(heads))
console.log("h3:", JSON.stringify(h3s))
console.log("render: paras=", (html.match(/<p>/g) || []).length, "h2=", (html.match(/<h2>/g) || []).length, "h3=", (html.match(/<h3>/g) || []).length)
console.log("words:", (mdNew.match(/\S+/g) || []).length)
if (heads.length !== 2 || h3s.length !== 4) throw new Error("Cấu trúc heading sai")

await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: mdNew } })
console.log("✓ Appendix dựng lại đúng cấu trúc")
await db.$disconnect()
