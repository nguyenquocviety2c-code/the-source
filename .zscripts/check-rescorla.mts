// Check Rescorla-Wagner article — is content truncated?
import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'fs'

function resolveDatabaseUrl(): string | undefined {
  const cur = process.env.DATABASE_URL ?? ''
  if (cur.startsWith('postgresql://') || cur.startsWith('postgres://')) return cur
  for (const f of ['.env.local', '.env']) {
    try {
      const text = readFileSync(f, 'utf-8')
      const m = text.match(/^\s*DATABASE_URL\s*=\s*((?:postgresql|postgres):\/\/[^\s]+)\s*$/m)
      if (m) return m[1].trim()
    } catch {}
  }
  return undefined
}

const url = resolveDatabaseUrl()
if (!url) { console.error('NO DB URL'); process.exit(1) }
const db = new PrismaClient({ datasources: { db: { url } } })

const arts = await db.article.findMany({
  where: { OR: [
    { title: { contains: 'Rescorla', mode: 'insensitive' } },
    { titleVi: { contains: 'Rescorla', mode: 'insensitive' } },
    { slug: { contains: 'rescorla' } },
  ] },
  orderBy: { createdAt: 'desc' },
  select: {
    id: true, title: true, titleVi: true, slug: true, lang: true, tier: true,
    status: true, wordCount: true, projectId: true, createdAt: true, updatedAt: true,
    settings: true, writtenById: true,
  },
})
for (const a of arts) {
  console.log(JSON.stringify(a, null, 2))
}
console.log(`\nFound ${arts.length} articles`)
await db.$disconnect()
