import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';

function words(s) {
  if (!s) return 0;
  return s.trim().split(/\s+/).filter(Boolean).length;
}

async function main() {
  // 1) All chapters of the book
  const chapters = await prisma.chapter.findMany({
    where: { bookId: BOOK },
    orderBy: { order: 'asc' },
    select: { id: true, title: true, order: true },
  });
  console.log('=== CHAPTERS ===');
  for (const ch of chapters) {
    console.log(`${ch.order}. ${ch.title} | id=${ch.id}`);
  }

  // 2) For each chapter: articles + word counts
  for (const ch of chapters) {
    const arts = await prisma.article.findMany({
      where: { chapterId: ch.id, parentArticleId: null, status: { not: 'rejected' } },
      orderBy: [{ chapterOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, title: true, chapterOrder: true, status: true, contentMd: true, appendix: true, wordCount: true },
    });
    let total = 0;
    console.log(`\n=== CHAPTER ${ch.order}: ${ch.title} — ${arts.length} articles ===`);
    for (const a of arts) {
      const w = words(a.contentMd);
      const aw = words(a.appendix);
      total += w;
      console.log(`  [${a.chapterOrder}] ${a.title} | ${a.status} | words=${w} appendixWords=${aw} dbWordCount=${a.wordCount}`);
    }
    console.log(`  TOTAL article words: ${total}`);

    // 3) bookSection body for this chapter
    const sec = await prisma.bookSection.findUnique({
      where: { bookId_key: { bookId: BOOK, key: `body:${ch.id}` } },
    });
    if (sec) {
      console.log(`  BODY section: words=${words(sec.contentMd)} | updated=${sec.updatedAt} | version=${sec.version}`);
      // first 300 chars
      console.log(`  BODY head: ${sec.contentMd.slice(0, 200).replace(/\n/g, ' ⏎ ')}`);
      console.log(`  BODY tail: ${sec.contentMd.slice(-200).replace(/\n/g, ' ⏎ ')}`);
    } else {
      console.log(`  BODY section: MISSING`);
    }
  }

  // 4) References & Appendix overview
  for (const key of ['references', 'appendix']) {
    const sec = await prisma.bookSection.findUnique({
      where: { bookId_key: { bookId: BOOK, key } },
    });
    if (!sec) { console.log(`\n${key.toUpperCase()}: MISSING`); continue; }
    const md = sec.contentMd;
    console.log(`\n=== ${key.toUpperCase()} === words=${words(md)} len=${md.length}`);
    const blocks = md.split(/^## /m).filter(Boolean);
    for (const b of blocks) {
      const title = b.split('\n')[0];
      console.log(`  block "${title}" words=${words(b)}`);
    }
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
