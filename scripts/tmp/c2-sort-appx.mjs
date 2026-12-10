// Sắp xếp đoạn chú giải Appendix chương 2 theo số tăng dần [32]→[45] (khớp khuôn chương 1)
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const row = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
const md = row.contentMd

// tách khối chương 2
const cut = md.indexOf("## Chapter 2")
const head = md.slice(0, cut)
const ch2Block = md.slice(cut)

// tách phần "### Annotated sources" và phần còn lại
const annCut = ch2Block.indexOf("### Annotated sources")
const annEnd = ch2Block.indexOf("### Datasets and evaluation metrics")
const annPart = ch2Block.slice(annCut, annEnd)
const rest = ch2Block.slice(annEnd)

// các đoạn chú giải: "**[n] Title.** Text…" — tách theo đoạn bắt đầu bằng **[
const paras = annPart.split("\n\n")
const labelParas = paras.filter(p => /^\*\*\[\d+\]/.test(p.trim()))
const others = paras.filter(p => p.trim() && !/^\*\*\[\d+\]/.test(p.trim()))
const sorted = [...labelParas].sort((a, b) => {
  const na = Number(a.match(/\*\*\[(\d+)\]/)[1])
  const nb = Number(b.match(/\*\*\[(\d+)\]/)[1])
  return na - nb
})
const nums = sorted.map(p => Number(p.match(/\*\*\[(\d+)\]/)[1]))
const expect = Array.from({ length: 14 }, (_, i) => 32 + i)
if (JSON.stringify(nums) !== JSON.stringify(expect)) throw new Error("Sai dãy số sau sắp: " + nums.join(","))
if (others.length !== 1 || !others[0].trim().startsWith("### Annotated sources")) throw new Error("Cấu trúc annPart lạ")

const annNew = others[0].trimEnd() + "\n\n" + sorted.join("\n\n") + "\n\n"
const mdNew = head + annNew + rest
await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: mdNew } })
console.log("sorted ✓ — dãy số:", nums.join(","))
console.log("words:", (mdNew.match(/\S+/g) || []).length)
await db.$disconnect()
