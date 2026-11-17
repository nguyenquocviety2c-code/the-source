// Kiểm chứng FIX ảnh data URI 17/11 — render 1 bài pending_gate2 bằng logic
// embedLocalImagesAsDataUri của adapters (KHÔNG đăng, KHÔNG ghi gì — chỉ in đếm).
import { readFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { PrismaClient } from "@prisma/client"

const envText = readFileSync(".env", "utf-8")
const m = envText.match(/^DATABASE_URL=(.+)$/m)
if (!m) { console.error("không tìm thấy DATABASE_URL trong .env"); process.exit(1) }
process.env.DATABASE_URL = m[1].trim()

const { marked } = await import("marked")
const db = new PrismaClient()

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" }
const re = /src=(["'])([^"']*\/images\/articles\/[^"']+)\1/g

const rows = await db.$queryRawUnsafe(
  `SELECT title, "contentMd" FROM public."Article" WHERE status='pending_gate2' LIMIT 1`,
)
if (!rows.length) { console.log("không có bài pending_gate2"); process.exit(0) }
const html = marked.parse(rows[0].contentMd || "", { async: false, gfm: true })
let found = 0, embedded = 0, bytes = 0
let result = html
for (const mm of [...html.matchAll(re)]) {
  found++
  const src = mm[2]
  const rel = src.slice(src.indexOf("/images/articles/"))
  try {
    const buf = await readFile(path.join(process.cwd(), "public", rel))
    const mime = MIME[path.extname(rel)] ?? "image/png"
    const dataUri = `data:${mime};base64,${buf.toString("base64")}`
    result = result.split(`src="${src}"`).join(`src="${dataUri}"`)
    result = result.split(`src='${src}'`).join(`src='${dataUri}'`)
    embedded++; bytes += buf.length
  } catch {
    console.log("FILE THIẾU:", rel)
  }
}
console.log("bài:", String(rows[0].title).slice(0, 70))
console.log(`ảnh: ${found} · nhúng được: ${embedded} · tổng ${(bytes / 1024).toFixed(0)}KB`)
console.log("còn sót URL preview-chat trong kết quả:", /preview-chat/.test(result) ? "CÓ (sai)" : "không (đúng)")
await db.$disconnect()
