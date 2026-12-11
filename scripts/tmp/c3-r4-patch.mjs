// ĐỢT 4 CHƯƠNG 3 (11/12) — vá 3 điểm số học/diễn đạt trong body:da3926a2.
// Căn cứ: c3-r4-restore-candidates.md §4 (rà 48 con số, 2 lỗi số học kế thừa từ nguồn + 1 diễn đạt).
// Idempotent: bỏ qua nếu đã vá.
import { createRequire } from 'module';
const require = createRequire('/home/z/my-project/the-source/package.json');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH3 = 'da3926a2-b18c-4be0-938e-ad0a3c7010e0';

const FIXES = [
  {
    id: 'RRF-consensus-example (k-frame)',
    old: 'collects 1/3 + 1/5 + 1/8 ≈ 0.608 — which can beat a document ranked 1st in one system and absent from the others, exactly the behaviour',
    new: 'collects 1/63 + 1/65 + 1/68 ≈ 0.046 — which beats a document ranked 1st in a single system and absent from the others (1/61 ≈ 0.016), exactly the behaviour',
  },
  {
    id: 'MSMARCO drop % (recompute 0.385→0.352)',
    old: 'a five-fold speedup bought with a 9.5% accuracy drop',
    new: 'a five-fold speedup bought with an 8.6% MRR drop',
  },
  {
    id: 'O(n×m) wording (n = query length)',
    old: 'cross-encoders scale as O(n×m) in query and document count',
    new: 'cross-encoders scale as O(n×m) in query length and document count',
  },
];

const sec = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } } });
let md = sec.contentMd;
const wc = (s) => (s || '').trim().split(/\s+/).length;
const citeCount = (s) => (s.match(/\[\d+(?:,\s*\d+)*\]/g) || []).reduce((t, c) => t + c.replace(/[\[\]\s]/g, '').split(',').length, 0);

console.log(`TRƯỚC: ${wc(md)} từ | ${citeCount(md)} lần dẫn nguồn`);
let applied = 0;
for (const f of FIXES) {
  if (md.includes(f.new)) { console.log(`= đã vá sẵn: ${f.id}`); continue; }
  const n = md.split(f.old).length - 1;
  if (n !== 1) { console.error(`✗ "${f.id}": xuất hiện ${n} lần (cần đúng 1) — HỦY toàn bộ`); process.exit(1); }
  md = md.replace(f.old, f.new);
  applied++;
  console.log(`✓ vá: ${f.id}`);
}
if (applied > 0) {
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } }, data: { contentMd: md } });
  console.log(`SAU: ${wc(md)} từ | ${citeCount(md)} lần dẫn nguồn (phải không đổi)`);
} else {
  console.log('Không có gì cần ghi DB.');
}
await db.$disconnect();
