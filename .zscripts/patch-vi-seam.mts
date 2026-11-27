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
const a = await db.article.findUnique({ where: { id: '4a6cac19-dcdd-4775-afa1-4ad46ef6765d' }, select: { contentVi: true } })
let vi = a.contentVi!
const before = vi
// duplicate seam: "tùy thuộc vào ...tùy thuộc vào" → "tùy thuộc vào"
const dup = 'thay đổi tùy thuộc vào ...tùy thuộc vào'
if (vi.includes(dup)) {
  vi = vi.replace(dup, 'thay đổi tùy thuộc vào')
  console.log('Patched duplicated phrase')
}
// bất kỳ dấu " ..." mồ côi khác ở mối nối (bảo hiểm)
vi = vi.replace(/\s*\.\.\.\s*(tùy thuộc vào)/g, ' $1').replace(/\.\.\.(?=\s+[a-zà-ỹA-Z])/g, '')
if (vi !== before) {
  await db.article.update({ where: { id: '4a6cac19-dcdd-4775-afa1-4ad46ef6765d' }, data: { contentVi: vi } })
  console.log('DB updated. Seam now:')
  const i = vi.indexOf('thay đổi tùy thuộc vào')
  console.log(JSON.stringify(vi.slice(i - 60, i + 260)))
} else console.log('No change needed')
await db.$disconnect()
