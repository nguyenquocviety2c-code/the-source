// ĐỢT 6 CH3 — kiểm cấu trúc body ch3 thay soi bản in (TB bỏ xuất bản thử PDF/EPUB đợt này):
// 9 mục 3.1-3.9 liền mạch, heading ## không trùng/thiếu, số từ khớp key-map đợt 5 (8.133).
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0"

const b = await db.bookSection.findUnique({
  where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } },
})
const hs = [...b.contentMd.matchAll(/^## .*$/gm)].map((m) => m[0])
console.log("SỐ MỤC ##:", hs.length)
for (const h of hs) console.log("  " + h.slice(0, 80))
const words = (b.contentMd.match(/\S+/g) || []).length
console.log("SỐ TỪ:", words)

// kiểm trích dẫn dạng {{key}} sót + nhóm [n, n] mẫu gộp
const leftover = (b.contentMd.match(/\{\{[^}]+\}\}/g) || []).length
const groups = [...b.contentMd.matchAll(/\[\d+(?:, \d+)+\]/g)].length
console.log("placeholder {{}} sót:", leftover, "| nhóm gộp [n, n]:", groups)
await db.$disconnect()
