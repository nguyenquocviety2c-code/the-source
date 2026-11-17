import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const arts = await db.article.findMany({ select: { id: true, slug: true, status: true, lang: true, contentMd: true, contentVi: true } })
const CAP_EN = /Illustration: AI-generated for The Source/
const CAP_VI = /Minh ho[ạa]: AI tạo cho The Source/
const DISC = /^##\s+(AI disclosure|AI Disclosure|Tuyên bố AI)\s*$/m
for (const a of arts) {
  const flags = []
  if (a.contentMd && CAP_EN.test(a.contentMd)) flags.push('captionEN')
  if (a.contentMd && CAP_VI.test(a.contentMd)) flags.push('captionVI(inEN)')
  if (a.contentMd && DISC.test(a.contentMd)) flags.push('disclosure(en)')
  if (a.contentVi) {
    if (CAP_EN.test(a.contentVi) || CAP_VI.test(a.contentVi)) flags.push('captionVI')
    if (DISC.test(a.contentVi)) flags.push('disclosure(vi)')
  }
  if (flags.length) console.log(`${a.status.padEnd(15)} ${a.lang} ${flags.join(',')}  ${a.slug}  (${a.id.slice(0,8)})`)
}
// Translator AgentRun gần đây
const runs = await db.agentRun.findMany({ where: { agentRole: 'translator' }, orderBy: { createdAt: 'desc' }, take: 6, select: { createdAt: true, action: true, resultSummary: true } })
console.log('\n--- Translator runs ---')
for (const r of runs) console.log(`${r.createdAt.toISOString()} ${r.action}: ${r.resultSummary?.slice(0,160)}`)
await db.$disconnect()
