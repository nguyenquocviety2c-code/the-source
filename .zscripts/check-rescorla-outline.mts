// Inspect outline + VI translation + budget for Rescorla article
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
const projectId = '5d06d07a-c62c-4f20-9074-67bbcfc5b475'

const a = await db.article.findUnique({ where: { id }, select: { contentVi: true, contentViAt: true, viReview: true, summary: true } })
console.log('=== VI translation present:', !!a.contentVi, '| at:', a.contentViAt, '| viReview:', !!a.viReview)
if (a.contentVi) console.log('VI tail 600:', a.contentVi.slice(-600))

const proj = await db.project.findUnique({ where: { id: projectId }, select: { llmUsed: true, llmBudget: true, code: true, researchQuestions: true } })
console.log('\n=== PROJECT budget:', JSON.stringify({ used: proj.llmUsed, budget: proj.llmBudget, code: proj.code }))
console.log('researchQuestions:', JSON.stringify(proj.researchQuestions))

// Job steps — outline from researcher
const steps = await db.jobStep.findMany({
  where: { job: { projectId } },
  orderBy: { createdAt: 'desc' },
  take: 60,
  select: { id: true, name: true, status: true, output: true, input: true, createdAt: true, jobId: true },
})
console.log('\n=== STEPS (latest 60) ===')
for (const s of steps) {
  console.log(`- ${s.createdAt.toISOString()} [${s.status}] ${s.name}`)
  if (s.name.includes('outline') || s.name.includes('plan') || s.name.includes('research')) {
    const o = typeof s.output === 'string' ? s.output : JSON.stringify(s.output)
    if (o && o !== 'null') console.log('  output:', o.slice(0, 3000))
  }
}
await db.$disconnect()
