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
const id = '4a6cac19-ddcd-4775-afa1-4ad46ef6765d'.slice(0, 8) + 'x' // noop guard
const realId = '4a6cac19-dcdd-4775-afa1-4ad46ef6765d'
const a = await db.article.findUnique({ where: { id: realId }, select: { contentMd: true } })
const md = a.contentMd ?? ''
const nums = [...md.matchAll(/\[(\d{1,2})\]/g)].map(m => Number(m[1]))
const distinct = [...new Set(nums)].sort((x, y) => x - y)
console.log('distinct citation markers in EN body:', JSON.stringify(distinct))
console.log('count [5]:', nums.filter(n => n === 5).length, '| count [1]:', nums.filter(n => n === 1).length)
console.log('first 300 chars:', JSON.stringify(md.slice(0, 300)))
await db.$disconnect()
