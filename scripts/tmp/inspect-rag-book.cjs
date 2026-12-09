require('dotenv').config({ override: true })
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
async function main() {
  const book = await db.book.findUnique({
    where: { slug: 'ban-do-cac-he-thong-rag-hien-dai' },
    include: { sections: true, chapters: { orderBy: { order: 'asc' }, include: { _count: { select: { articles: true } } } } },
  })
  if (!book) { console.log('NO RAG BOOK'); return }
  console.log('BOOK:', JSON.stringify({ id: book.id, title: book.title, subtitle: book.subtitle, coverImage: book.coverImage, status: book.status }, null, 1))
  console.log('SECTIONS:', book.sections.map(s => ({ key: s.key, len: s.contentMd.length })))
  for (const ch of book.chapters) {
    console.log(`CH ${ch.order} [${ch.id.slice(0, 8)}] "${ch.title}" — ${ch._count.articles} bài — desc: ${(ch.description || '').slice(0, 60)}`)
  }
  const arts = await db.article.findMany({
    where: { chapter: { bookId: book.id }, parentArticleId: null, status: { not: 'rejected' } },
    select: { id: true, title: true, titleVi: true, status: true, wordCount: true, chapterId: true, chapterOrder: true, _count: { select: { sources: true } } },
  })
  console.log('ARTICLES:', arts.length)
  for (const a of arts) console.log(`  [${a.status}] ch=${a.chapterId ? a.chapterId.slice(0, 8) : '-'} ord=${a.chapterOrder} en=${a.wordCount ?? 0}w vi=${a.titleVi ? 'Y' : 'N'} src=${a._count.sources} :: ${a.title.slice(0, 70)}`)
  await db.$disconnect()
}
main().catch(e => { console.error(e); process.exit(1) })
