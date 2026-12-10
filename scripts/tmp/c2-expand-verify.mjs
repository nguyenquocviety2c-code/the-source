// Final verification of the expanded Chapter 2 (body / references / appendix)
import { PrismaClient } from '@prisma/client';

const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH2 = 'a558759c-d86b-44e0-88d2-3e1d21184537';
const db = new PrismaClient();

async function main() {
  const body = (await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH2}` } } })).contentMd;
  const refs = (await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'references' } } })).contentMd;
  const appx = (await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'appendix' } } })).contentMd;

  console.log('═══ 1) BODY ═══');
  const words = body.trim().split(/\s+/).length;
  console.log('words:', words, '(was 3992)');
  const heads = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]);
  heads.forEach((h) => console.log('  ', h));
  const cites = new Set();
  for (const m of body.matchAll(/\[([0-9][0-9, ]*[0-9])\]/g)) m[1].split(',').forEach((x) => cites.add(parseInt(x.trim(), 10)));
  const arr = [...cites].sort((a, b) => a - b);
  console.log('citations used (' + arr.length + '):', arr.join(','));
  if (/\{\{|TODO|XXX|undefined|NaN/.test(body)) { console.log('!! PLACEHOLDER LEAK'); } else { console.log('no placeholder leaks'); }

  console.log('\n═══ 2) REFERENCES ═══');
  const entries = [...refs.matchAll(/^\[(\d+)\] (.+)$/gm)];
  console.log('total entries:', entries.length);
  const nums = entries.map((m) => parseInt(m[1], 10));
  const seq = nums.every((n, i) => n === i + 1);
  console.log('sequential 1..54?', seq, '| max =', Math.max(...nums));
  const blocks = refs.split(/^## /m).filter(Boolean).map((b) => ({ title: b.split('\n')[0], n: (b.match(/^\[(\d+)\]/gm) || []).length }));
  blocks.forEach((b) => console.log(`  block "${b.title}" — ${b.n} entries`));
  const missing = arr.filter((n) => !nums.includes(n));
  console.log('citations without reference entry:', missing.length ? missing : 'none');

  console.log('\n═══ 3) APPENDIX ═══');
  const ch2Idx = appx.indexOf('## Chapter 2 — Query Transformation');
  const ch2Appx = appx.slice(ch2Idx);
  const ann = [...ch2Appx.matchAll(/^\*\*\[(\d+)\]\s/gm)].map((m) => parseInt(m[1], 10));
  console.log('ch2 annotations (' + ann.length + '):', ann.join(','));
  const annMissing = [];
  for (let n = 32; n <= 54; n++) if (!ann.includes(n)) annMissing.push(n);
  console.log('annotations missing for [32..54]:', annMissing.length ? annMissing : 'none');
  const dsParas = [...ch2Appx.matchAll(/^\*\*([^*]+\.)\*\*/gm)].map((m) => m[1]);
  console.log('ch2 datasets paragraphs:', dsParas.length);
  dsParas.forEach((d) => console.log('  -', d));
  console.log('appendix total words:', appx.trim().split(/\s+/).length, '(was 2748)');
  const appxWordsCh2 = ch2Appx.trim().split(/\s+/).length;
  console.log('appendix ch2 block words:', appxWordsCh2, '(was 1146)');

  // blank-line separation check in references (collapse guard)
  const badRefBlocks = refs.split('\n\n').filter((p) => p.includes('] ') && p.includes('] ' + '') && (p.match(/^\[\d+\]/gm) || []).length > 1);
  console.log('reference paragraphs with >1 entry (collapse risk):', badRefBlocks.length);

  console.log('\n═══ SUMMARY ═══');
  console.log(`body: ${words} words (x${(words / 3992).toFixed(2)} of previous)`);
  console.log(`references: ${entries.length} entries ([1]–[${Math.max(...nums)}]); ch2 block = 23 entries`);
  console.log(`appendix ch2: ${ann.length} annotations, ${dsParas.length} dataset paragraphs`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
