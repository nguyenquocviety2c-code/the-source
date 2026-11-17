import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const scheds = await db.publishSchedule.findMany({ orderBy: { publishedAt: 'asc' }, select: { id: true, articleId: true, platform: true, status: true, remoteId: true, note: true, publishedAt: true } })
for (const s of scheds) {
  console.log(`${s.platform.padEnd(8)} ${s.status.padEnd(10)} ${s.publishedAt?.toISOString().slice(0,16)} remoteId=${s.remoteId} article=${s.articleId.slice(0,8)} ${s.note?.slice(0,60)}`)
}
await db.$disconnect()
