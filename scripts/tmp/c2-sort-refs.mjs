// Sắp xếp mục References khối chương 2 theo số tăng dần [32]→[45] (khớp khối chương 1)
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const row = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
const md = row.contentMd
const cut = md.indexOf("## Chapter 2")
const head = md.slice(0, cut)
const ch2 = md.slice(cut)

const lines = ch2.split("\n")
const headLines = [] // "## Chapter 2 …" + dòng trống đầu
let i = 0
while (i < lines.length && !/^\[\d+\]/.test(lines[i])) { headLines.push(lines[i]); i++ }
const entryBlocks = []
let cur = null
for (; i < lines.length; i++) {
  if (/^\[\d+\]/.test(lines[i])) { if (cur) entryBlocks.push(cur); cur = [lines[i]] }
  else if (cur) cur.push(lines[i])
}
if (cur) entryBlocks.push(cur)
const entries = entryBlocks.map(b => b.join("\n").trim())
const nums = entries.map(e => Number(e.match(/^\[(\d+)\]/)[1]))
const expect = Array.from({ length: 14 }, (_, k) => 32 + k)
if (JSON.stringify([...nums].sort((a, b) => a - b)) !== JSON.stringify(expect)) throw new Error("Dãy số lạ: " + nums.join(","))
const sorted = [...entries].sort((a, b) => Number(a.match(/^\[(\d+)\]/)[1]) - Number(b.match(/^\[(\d+)\]/)[1]))
const mdNew = head.trimEnd() + "\n\n" + headLines.map(s => s.trim()).filter(Boolean).join("\n\n") + "\n\n" + sorted.join("\n\n") + "\n"
await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: mdNew } })
console.log("refs ch2 sorted:", sorted.map(e => e.match(/^\[(\d+)\]/)[1]).join(","))
console.log("refs words:", (mdNew.match(/\S+/g) || []).length)
await db.$disconnect()
