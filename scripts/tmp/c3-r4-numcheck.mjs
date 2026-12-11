// ĐỢT 4 CHƯƠNG 3 (11/12) — kiểm lại mọi con số trong body + truy STAR-RAG/KG-Anchored trong References sách.
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
const require = createRequire('/home/z/my-project/the-source/package.json');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH3 = 'da3926a2-b18c-4be0-938e-ad0a3c7010e0';
const { readFileSync } = require('fs');
const SRC = readFileSync('/home/z/my-project/the-source/scripts/tmp/c3-bodies.txt', 'utf8');

const body = (await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } } })).contentMd;
const refs = (await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'references' } } })).contentMd;

// 1) STAR-RAG / KG-Anchored đã có trong References sách?
console.log('════ KIỂM NGUỒN ỨNG VIÊN TRONG REFERENCES SÁCH ════');
for (const pat of ['STAR-RAG', 'KG-Anchored', 'Power System', 'Bandit', 'Government Scheme', 'Marathi']) {
  const m = refs.match(new RegExp(`\\[[0-9]+\\][^\\n]*${pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\n]*`, 'i'));
  console.log(`   ${pat.padEnd(18)} → ${m ? m[0].slice(0, 110) : 'KHÔNG có trong sách'}`);
}

// 2) trích xuất mọi con số trong body (bỏ trích dẫn [n])
const stripped = body.replace(/\[\d+(?:,\s*\d+)*\]/g, '§');
const seen = new Map();
const re = /(\d[\d,]*(?:\.\d+)?)(%|K\b)?/g;
let m;
while ((m = re.exec(stripped))) {
  const num = m[1] + (m[2] || '');
  const ctx = stripped.slice(Math.max(0, m.index - 70), m.index + 30).replace(/\s+/g, ' ').trim();
  if (!seen.has(num)) seen.set(num, []);
  seen.get(num).push(ctx);
}
const rows = [];
console.log(`\n════ ${seen.size} CON SỐ KHÁC NHAU TRONG BODY (đối chiếu c3-bodies.txt) ════`);
for (const [num, ctxs] of seen) {
  const bare = num.replace(/%|K/, '');
  const inSrc = SRC.includes(bare);
  console.log(`${num.padStart(7)} | ${inSrc ? 'có trong nguồn' : '★ KHÔNG thấy'} | ${ctxs[0].slice(-75)}`);
  rows.push(`${num} | ${inSrc ? 'co' : 'KHONG'} | ${ctxs[0].slice(-75)}`);
}
writeFileSync('/home/z/my-project/the-source/scripts/tmp/c3-r4-number-raw.txt', rows.join('\n'));
await db.$disconnect();
