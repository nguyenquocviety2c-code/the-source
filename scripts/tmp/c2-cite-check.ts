import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
  const sec = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'body:e34477c1-4c33-474f-83f1-84854b8bf911' } } });
  const md = sec?.contentMd ?? '';
  // citation markers in ch1 body
  const markers = [...md.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]);
  console.log('CH1 body citation markers count:', markers.length);
  console.log([...new Set(markers)].join(', '));
  // does ch1 body have footnote-style [N] refs?
  const bracketRefs = [...md.matchAll(/\[(\d+)\]/g)].map((m) => m[1]);
  console.log('CH1 body [N] markers:', bracketRefs.length, [...new Set(bracketRefs)].slice(0, 40).join(','));
  // check ch2 body too
  const sec2 = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'body:a558759c-d86b-44e0-88d2-3e1d21184537' } } });
  const md2 = sec2?.contentMd ?? '';
  const markers2 = [...md2.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]);
  console.log('\nCH2 body citation markers count:', markers2.length);
  console.log([...new Set(markers2)].join(', '));
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
