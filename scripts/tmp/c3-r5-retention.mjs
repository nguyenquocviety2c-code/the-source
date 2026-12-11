// ĐỢT 5 CHƯƠNG 3 (11/12) — đo tỷ lệ giữ nguyên liệu ch1/ch2/ch3 + dump body ch3 hiện tại.
// Khuôn: ch3-audit.mjs (cùng phương pháp core = bài trừ References/Research Appendix).
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
const require = createRequire('/home/z/my-project/the-source/package.json');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH = {
  ch1: 'e34477c1-4c33-474f-83f1-84854b8bf911',
  ch2: 'a558759c-d86b-44e0-88d2-3e1d21184537',
  ch3: 'da3926a2-b18c-4be0-938e-ad0a3c7010e0',
};

const wc = (s) => (s || '').trim() ? (s || '').trim().split(/\s+/).length : 0;
const trunc = (s, n = 70) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);

function splitSections(md) {
  const lines = (md || '').split('\n');
  const map = []; let cur = null, buf = [];
  for (const ln of lines) {
    const m = ln.match(/^##\s+(.*)$/);
    if (m) { if (cur) map.push({ h: cur, text: buf.join('\n') }); cur = m[1].trim(); buf = []; }
    else if (cur) buf.push(ln);
  }
  if (cur) map.push({ h: cur, text: buf.join('\n') });
  return map;
}
function coreWords(a) {
  const secs = splitSections(a.contentMd);
  const coreSecs = secs.filter(s => !/^references$/i.test(s.h) && !/research appendix|dataset/i.test(s.h));
  return coreSecs.reduce((t, s) => t + wc(s.h) + wc(s.text), 0);
}

const chapters = await db.chapter.findMany({ where: { bookId: BOOK }, orderBy: { order: 'asc' } });
console.log('════ DANH SÁCH CHƯƠNG ════');
for (const c of chapters) console.log(`  order=${c.order} | ${trunc(c.title, 60)} | ${c.id}`);

const out = [];
console.log('\n════ TỶ LỆ GIỮ NGUYÊN LIỆU (body / core các bài) ════');
const ratios = {};
for (const [k, id] of Object.entries(CH)) {
  const bodySec = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${id}` } } });
  const bodyW = wc(bodySec?.contentMd);
  const arts = await db.article.findMany({
    where: { chapterId: id, parentArticleId: null, status: { not: 'rejected' } },
    orderBy: [{ chapterOrder: 'asc' }, { createdAt: 'asc' }],
  });
  const cores = arts.map(a => ({ title: a.title, core: coreWords(a), total: wc(a.contentMd) }));
  const totalCore = cores.reduce((t, c) => t + c.core, 0);
  const totalAll = cores.reduce((t, c) => t + c.total, 0);
  const ratioCore = totalCore ? bodyW / totalCore : 0;
  const ratioAll = totalAll ? bodyW / totalAll : 0;
  ratios[k] = { bodyW, totalCore, totalAll, arts: arts.length, ratioCore, ratioAll };
  console.log(`${k.toUpperCase()}: body ${bodyW} | core ${totalCore} (${arts.length} bài) = ${(ratioCore * 100).toFixed(1)}% | TOÀN BỘ từ liệu ${totalAll} = ${(ratioAll * 100).toFixed(1)}%`);
  if (k === 'ch3') {
    for (const c of cores) console.log(`   · ${trunc(c.title, 58)} [core ${c.core} / toàn ${c.total}]`);
    writeFileSync('/home/z/my-project/the-source/scripts/tmp/c3-r5-body-after.md', bodySec?.contentMd || '');
  }
  out.push(`${k}: body ${bodyW} | core ${totalCore} = ${(ratioCore * 100).toFixed(1)}% | toàn bộ ${totalAll} = ${(ratioAll * 100).toFixed(1)}%`);
}
// mục tiêu đợt 5 — thước đo "toàn bộ từ liệu" (cách đo ch1/ch2 khi rà soát)
const ch3 = ratios.ch3;
const need46 = Math.round(0.46 * ch3.totalAll);
console.log(`\n>> CH3 hiện ${(ch3.ratioAll * 100).toFixed(1)}% (thước toàn bộ) | mục tiêu ~46% × ${ch3.totalAll} = ${need46} từ body => cần khôi phục ~${need46 - ch3.bodyW} từ`);
out.push(`CH3 cần khôi phục ~${need46 - ch3.bodyW} từ để đạt 46% (thước toàn bộ)`);

writeFileSync('/home/z/my-project/the-source/scripts/tmp/c3-r5-retention.txt', out.join('\n'));
await db.$disconnect();
