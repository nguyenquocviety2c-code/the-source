import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';

function words(s) {
  if (!s) return 0;
  return s.trim().split(/\s+/).filter(Boolean).length;
}

async function main() {
  const secs = await prisma.bookSection.findMany({
    where: { bookId: BOOK },
    orderBy: { key: 'asc' },
    select: { key: true, contentMd: true, updatedAt: true },
  });
  console.log(`=== ${secs.length} BOOK SECTIONS ===`);
  for (const s of secs) {
    const w = words(s.contentMd);
    const head = s.contentMd.slice(0, 120).replace(/\n/g, ' ⏎ ');
    console.log(`key=${s.key} | words=${w} | updated=${s.updatedAt.toISOString()}`);
    console.log(`   head: ${head}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
