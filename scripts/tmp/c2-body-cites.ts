import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
  const sec2 = await prisma.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'body:a558759c-d86b-44e0-88d2-3e1d21184537' } } });
  const md = sec2?.contentMd ?? '';
  const nums = [...md.matchAll(/\[(\d+)\]/g)].map((m) => parseInt(m[1], 10));
  const uniq = [...new Set(nums)].sort((a, b) => a - b);
  console.log('CH2 body [N] citations: total', nums.length);
  console.log('unique numbers:', uniq.join(', '));
  console.log('out of range (>45 or <1):', uniq.filter((n) => n > 45 || n < 1).join(', ') || 'none');
  // per-section heading list
  const heads = [...md.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]);
  console.log('\nheadings:');
  heads.forEach((h) => console.log('  ', h));
  // paragraphs count
  const paras = md.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
  console.log('paragraph blocks:', paras.length);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
