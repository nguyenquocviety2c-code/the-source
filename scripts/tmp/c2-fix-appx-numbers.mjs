// Sửa số chú giải Appendix chương 2 cho khớp số References thực tế (gán theo
// thứ tự xuất hiện trong body). Neo xác định bằng TÊN nguồn.
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const FIX = [
  ["A Survey of Large Language Model Agents for Question Answering", 36],
  ["Large Language Model Agents for Biomedicine", 35],
  ["ReCAP: Recursive Context-Aware Reasoning and Planning", 39],
  ["KG-Anchored RAG: Retrieval-Augmented Generation for Power System", 41],
  ["Research on Graph-Retrieval Augmented Generation Based on Historical", 42],
  ["KA-RAG: Integrating Knowledge Graphs and Agentic", 40],
  ["HybridRAG: Integrating Knowledge Graphs and Vector Retrieval", 43],
  ["Integrating Knowledge Graphs with Retrieval-Augmented Generation to Automate IoT", 44],
  ["Dialogue Benchmark Generation from Knowledge Graphs", 45],
  ["Enhancing Retrieval Augmented Generation Systems with Knowledge Graphs", 38],
]
const row = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
let md = row.contentMd
let changes = 0
for (const [title, n] of FIX) {
  const esc = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const r = new RegExp(`\\*\\*\\[(\\d+)\\] (${esc})`, "g")
  md = md.replace(r, (_m, _old, t) => {
    changes++
    return `**[${n}] ${t}`
  })
}
await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: md } })
console.log("labels fixed:", changes)
// kiểm chứng lại theo khối chương 2
const ch2Block = md.split("## Chapter 2")[1]
const labels = [...ch2Block.matchAll(/\*\*\[(\d+)\] (.+?)\*\*/g)].map(m => [Number(m[1]), m[2].slice(0, 45)])
for (const [n, t] of labels) console.log(`[${n}] ${t}`)
await db.$disconnect()
