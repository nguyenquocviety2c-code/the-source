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
const a = await db.article.findUnique({ where: { id }, select: { contentMd: true, summary: true } })
const imgs = (a.contentMd ?? '').match(/!\[[^\]]*\]\([^)]+\)/g) || []
console.log('IMAGES in EN:', imgs.length, imgs.slice(0, 5))
console.log('SUMMARY:', a.summary)
const links = await db.articleSource.findMany({ where: { articleId: id }, include: { source: true }, orderBy: { citationNo: 'asc' } })
console.log('SOURCES:', links.length)
for (const l of links) {
  const s = l.source
  console.log(`[${l.citationNo}] ${s.title.slice(0, 90)} | ${s.venue ?? '?'} | ${s.pubDate?.toISOString?.().slice(0, 10) ?? '?'} | DOI: ${s.doi ?? 'none'}`)
}
await db.$disconnect()
