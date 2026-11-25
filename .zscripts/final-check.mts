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
  select: { wordCount: true, contentMd: true, contentVi: true, viReview: true, viReviewedAt: true, status: true },
})
const md = a.contentMd!
const vi = a.contentVi ?? ''
console.log('status:', a.status, '| wordCount:', a.wordCount)
console.log('EN ends OK:', /[.!?"')\]]$/.test(md.trimEnd().slice(-1)), '| EN chars:', md.length)
console.log('VI ends OK:', /[.!?"')\]]$/.test(vi.trimEnd().slice(-1)), '| VI chars:', vi.length)
console.log('viReviewedAt:', a.viReviewedAt, '| viReview pairs:', a.viReview ? (JSON.parse(JSON.stringify(a.viReview)).pairs ?? '?') : 'null (chưa xong)')
const proj = await db.project.findUnique({ where: { id: '5d06d07a-c62c-4f20-9074-67bbcfc5b475' }, select: { llmUsed: true, llmBudget: true } })
console.log('budget project (phải vẫn 57/60):', proj.llmUsed + '/' + proj.llmBudget)
const runs = await db.agentRun.findMany({ where: { projectId: '5d06d07a-c62c-4f20-9074-67bbcfc5b475' }, orderBy: { createdAt: 'desc' }, take: 3, select: { agentRole: true, action: true, resultSummary: true, createdAt: true } })
for (const r of runs) console.log('run:', r.createdAt.toISOString(), r.agentRole, r.action, '—', (r.resultSummary ?? '').slice(0, 120))
await db.$disconnect()
