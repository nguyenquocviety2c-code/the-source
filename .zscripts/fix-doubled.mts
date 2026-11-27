import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'fs'
function resolveDatabaseUrl(): string {
  const cur = process.env.DATABASE_URL ?? ''
  if (cur.startsWith('postgresql://') || cur.startsWith('postgres://')) return cur
  for (const f of ['.env.local', '.env']) {
    try {
      const text = readFileSync(f, 'utf-8')
      const m = text.match(/^\s*DATABASE_URL\s*=\s*((?:postgresql|postgres):\/\/[^\s]+)\s*$/m)
      if (m) return m[1].trim()
    } catch {}
  }
  throw new Error('NO DB URL')
}
const db = new PrismaClient({ datasources: { db: { url: resolveDatabaseUrl() } } })
const id = '4a6cac19-dcdd-4775-afa1-4ad46ef6765d'
const a = await db.article.findUnique({ where: { id }, select: { contentVi: true } })
let vi = a.contentVi!
const before = vi
// Lượt vi-review 06:42 áp 1 vá hỏng: "sức liên kết liên kết (associative strength)"
// (LLM "thêm từ liên kết" — guard độ dài không bắt được sự lặp từ) → dọn
vi = vi.replace(/sức liên kết liên kết \(associative strength\)/g, 'sức liên kết (associative strength)')
// các cặp từ lặp tương tự có thể sinh cùng lượt (bảo hiểm cơ khí)
vi = vi.replace(/\b(\w+) \1\b/g, (m) => (/liên kết|tính toán|thời gian/.test(m) ? m.replace(/ (\w+)$/, '') : m))
if (vi !== before) {
  await db.article.update({ where: { id }, data: { contentVi: vi } })
  console.log('Fixed. Doubled word remaining:', vi.includes('liên kết liên kết'))
} else console.log('No doubled fix needed')
await db.$disconnect()
