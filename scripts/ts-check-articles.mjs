import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const arts = await db.article.findMany({
  select: { id: true, slug: true, title: true, status: true, lang: true, tier: true, titleVi: true, updatedAt: true }
})
for (const a of arts) {
  console.log(`${a.status.padEnd(16)} lang=${a.lang} tier=${a.tier||'-'} ${a.slug}`)
  console.log(`   id=${a.id} | titleVi=${a.titleVi ? 'YES' : 'no'} | ${a.title.slice(0,70)}`)
}
await db.$disconnect()
