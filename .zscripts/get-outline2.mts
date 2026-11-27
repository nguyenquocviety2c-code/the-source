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
const steps = await db.jobStep.findMany({
  where: { job: { projectId: '5d06d07a-c62c-4f20-9074-67bbcfc5b475' }, name: 'research:outline' },
  orderBy: { startedAt: 'desc' },
  take: 1,
  select: { output: true },
})
const out = JSON.parse(JSON.stringify(steps[0].output))
console.log('THESIS:', out.thesis)
for (const s of out.sections) {
  console.log('\n## ' + s.heading + ' [refs: ' + JSON.stringify(s.sourceRefs) + ']')
  for (const p of s.points) console.log('  - ' + p)
}
await db.$disconnect()
