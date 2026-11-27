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
const projectId = '5d06d07a-c62c-4f20-9074-67bbcfc5b475'
const steps = await db.jobStep.findMany({
  where: { job: { projectId } },
  orderBy: { startedAt: 'desc' },
  take: 80,
  select: { name: true, status: true, output: true, startedAt: true },
})
for (const s of steps) {
  console.log(`- ${s.startedAt?.toISOString?.() ?? ''} [${s.status}] ${s.name}`)
  if (/outline|plan/i.test(s.name)) {
    const o = JSON.stringify(s.output)
    if (o && o !== 'null') console.log('  OUT:', o.slice(0, 4000))
  }
}
await db.$disconnect()
