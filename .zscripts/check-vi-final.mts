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
const a = await db.article.findUnique({
  where: { id: '4a6cac19-dcdd-4775-afa1-4ad46ef6765d' },
  select: { contentVi: true, titleVi: true, viReview: true, viReviewedAt: true },
})
console.log('viReviewedAt:', a.viReviewedAt)
console.log('titleVi:', a.titleVi)
const vi = a.contentVi ?? ''
console.log('VI chars:', vi.length)
console.log('has doubled "liên kết liên kết":', vi.includes('liên kết liên kết'))
console.log('ends OK:', /[.!?"')\]]$/.test(vi.trimEnd().slice(-1)))
const cjk = vi.match(/[\u3400-\u9fff\uf900-\ufaff]/g)
console.log('CJK:', cjk ? [...new Set(cjk)].slice(0, 10).join(' ') : 'none')
await db.$disconnect()
