import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
  const sec2 = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'body:a558759c-d86b-44e0-88d2-3e1d21184537' } } });
  const md = sec2?.contentMd ?? '';
  console.log('=== CH2 BODY current (full) ===');
  console.log('length:', md.length, 'words:', md.trim().split(/\s+/).length);
  // print a middle slice to inspect citation style
  console.log('--- sample from 2.4 section ---');
  const idx = md.indexOf('## 2.4');
  console.log(md.slice(idx, idx + 1200));
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
