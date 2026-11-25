// Inspect Rescorla article ending + reviews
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

const a = await db.article.findUnique({ where: { id }, include: { reviews: true, writerRun: true, project: true } })

console.log('=== WORD COUNT (claimed):', a.wordCount)
const words = (a.contentMd ?? '').trim().split(/\s+/).length
console.log('=== WORD COUNT (actual contentMd):', words)
console.log('=== contentMd length:', (a.contentMd ?? '').length, 'chars')
console.log('=== HEADINGS ===')
for (const m of (a.contentMd ?? '').matchAll(/^##\s+.*$/gm)) console.log(m[0])
console.log('\n=== LAST 2500 CHARS OF contentMd ===')
console.log(a.contentMd?.slice(-2500))
console.log('\n=== REVIEWS ===')
for (const r of a.reviews) {
  console.log(`--- ${r.reviewer} verdict=${r.verdict} total=${r.total} at ${r.createdAt.toISOString()}`)
  console.log('scores:', JSON.stringify(r.scores))
  if (r.notes) console.log('notes:', r.notes.slice(0, 1500))
}
console.log('\n=== PROJECT settings (word frame) ===')
const p = a.project
console.log('project code:', p.code, '| productType:', p.productType, '| status:', p.status)
console.log('project settings:', JSON.stringify(p.settings)?.slice(0, 2000))
console.log('\n=== writerRun ===')
console.log(JSON.stringify(a.writerRun, null, 2)?.slice(0, 1200))
await db.$disconnect()
