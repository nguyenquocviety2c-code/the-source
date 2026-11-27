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
const links = await db.articleSource.findMany({
  where: { articleId: '4a6cac19-dcdd-4775-afa1-4ad46ef6765d' },
  include: { source: true },
  orderBy: { citationNo: 'asc' },
})
for (const l of links) {
  const s = l.source
  console.log(`[${l.citationNo}] TITLE: ${s.title}`)
  console.log(`   AUTHORS: ${JSON.stringify(s.authors)}`)
  console.log(`   VENUE: ${s.venue} | DATE: ${s.pubDate?.toISOString?.().slice(0, 10)} | DOI: ${s.doi}`)
  console.log(`   ABSTRACT: ${(s.abstract ?? '').slice(0, 700)}`)
  console.log('')
}
await db.$disconnect()
