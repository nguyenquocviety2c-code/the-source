import { PrismaClient } from '@prisma/client';
import { writeFileSync } from 'node:fs';

async function main() {
  const prisma = new PrismaClient();
  const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
  const refs = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'references' } } });
  const appx = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'appendix' } } });
  writeFileSync('scripts/tmp/current-references.md', refs?.contentMd ?? '');
  writeFileSync('scripts/tmp/current-appendix.md', appx?.contentMd ?? '');
  console.log('refs words:', (refs?.contentMd ?? '').trim().split(/\s+/).length);
  console.log('appx words:', (appx?.contentMd ?? '').trim().split(/\s+/).length);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
