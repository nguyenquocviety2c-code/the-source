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
  select: { contentMd: true, contentVi: true, wordCount: true, contentViAt: true, viReview: true, viReviewedAt: true, status: true },
})
console.log('wordCount:', a.wordCount, '| status:', a.status, '| contentViAt:', a.contentViAt, '| viReview:', a.viReview, '| viReviewedAt:', a.viReviewedAt)
console.log('=== EN HEADINGS ===')
for (const m of (a.contentMd ?? '').matchAll(/^##\s+.*$/gm)) console.log(m[0])
console.log('=== EN soft VI chars (should be Spanish names only) ===')
const VI_RE = /[ăâêôơưĂÂÊÔƠƯĐđáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/g
const words = (a.contentMd ?? '').match(new RegExp('[A-Za-z]*[' + VI_RE.source.slice(1, -1) + '][A-Za-z]*', 'g')) || []
console.log('words w/ accented chars:', JSON.stringify([...new Set(words)]))
console.log('=== EN References section ===')
const refIdx = a.contentMd!.search(/^##\s+References\s*$/m)
console.log(a.contentMd!.slice(refIdx, refIdx + 700))
console.log('=== EN Research Appendix head ===')
const appIdx = a.contentMd!.search(/^##\s+Research Appendix\s*$/m)
console.log(a.contentMd!.slice(appIdx, appIdx + 400))
console.log('=== VI SEAM (vị trí nối bản dịch) ===')
const viSeamIdx = 25418 - 300
console.log(JSON.stringify(a.contentVi!.slice(viSeamIdx, viSeamIdx + 600)))
console.log('=== VI headings ===')
for (const m of (a.contentVi ?? '').matchAll(/^##\s+.*$/gm)) console.log(m[0])
console.log('=== CJK check VI ===', /[\u3400-\u9fff\uf900-\ufaff]/.test(a.contentVi ?? ''))
await db.$disconnect()
