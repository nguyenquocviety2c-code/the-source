// ĐỢT 4 CHƯƠNG 3 (11/12) — ngữ cảnh chuyển tiếp: đuôi ch2 + đầu/cuối ch3 + đếm trích dẫn.
import { createRequire } from 'module';
const require = createRequire('/home/z/my-project/the-source/package.json');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH2 = 'a558759c-d86b-44e0-88d2-3e1d21184537';
const CH3 = 'da3926a2-b18c-4be0-938e-ad0a3c7010e0';

const wc = (s) => (s || '').trim().split(/\s+/).length;

const ch2 = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH2}` } } });
const ch3 = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } } });

const tail = (ch2.contentMd || '').trim().split(/\n\n/).slice(-2).join('\n\n');
console.log('════ ĐUÔI CHƯƠNG 2 (2 đoạn cuối) ════');
console.log(tail.slice(-1400));
console.log('\n════ ĐẦU CHƯƠNG 3 (đoạn mở đầu — 60 từ) ════');
console.log((ch3.contentMd || '').split(/\n\n/)[0].split(/\s+/).slice(0, 60).join(' '));

// đếm trích dẫn trong body ch3
const cites = (ch3.contentMd || '').match(/\[\d+(?:,\s*\d+)*\]/g) || [];
const totalN = cites.reduce((t, c) => t + c.replace(/[\[\]\s]/g, '').split(',').length, 0);
console.log(`\n════ TRÍCH DẪN BODY CH3: ${cites.length} nhóm [..], tổng ${totalN} lần dẫn nguồn ════`);

// cấu trúc khối References/Appendix toàn sách
for (const key of ['references', 'appendix']) {
  const sec = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key } } });
  const md = sec?.contentMd || '';
  console.log(`\n════ KHỐI ${key.toUpperCase()} — các heading ## ════`);
  let cur = 'TRƯỚC KHỐI ĐẦU', count = 0;
  for (const ln of md.split('\n')) {
    if (/^##\s+/.test(ln)) {
      if (cur) console.log(`   [${count} mục] ${cur}`);
      cur = ln.replace(/^##\s+/, '').trim(); count = 0;
    } else if (/^\[\d+\]/.test(ln.trim())) count++;
  }
  if (cur) console.log(`   [${count} mục] ${cur}`);
}
await db.$disconnect();
