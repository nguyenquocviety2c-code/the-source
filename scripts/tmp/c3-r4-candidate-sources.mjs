// ĐỢT 4 CHƯƠNG 3 (11/12) — truy nguồn gốc trích dẫn bandit-rag / gov-scheme / [56] score-distributions
// trong References RAW của 7 bài gốc (phần bị c3-bodies.txt lược bỏ).
import { createRequire } from 'module';
const require = createRequire('/home/z/my-project/the-source/package.json');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const CH3 = 'da3926a2-b18c-4be0-938e-ad0a3c7010e0';

const arts = await db.article.findMany({
  where: { chapterId: CH3, parentArticleId: null, status: { not: 'rejected' } },
  orderBy: [{ chapterOrder: 'asc' }, { createdAt: 'asc' }],
});
const PAT = /bandit|non-stationary|government scheme|marathi|score distributions|rank fusion approach/i;
for (const a of arts) {
  const md = a.contentMd || '';
  // tìm đoạn References của bài
  const lines = md.split('\n');
  let inRefs = false;
  const hits = [];
  let curTitle = null;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const m = ln.match(/^##\s+(.*)$/);
    if (m) { curTitle = m[1].trim(); inRefs = /^references$/i.test(curTitle); continue; }
    if (inRefs && PAT.test(ln)) hits.push(ln.trim().slice(0, 160));
  }
  // và trong phần thân bài (ngoài References)
  const bodyHit = [];
  let sawRefs = false;
  for (const ln of lines) {
    const m = ln.match(/^##\s+(.*)$/);
    if (m) { sawRefs = /^references$/i.test(m[1].trim()); continue; }
    if (!sawRefs && PAT.test(ln)) bodyHit.push(ln.trim().slice(0, 200));
  }
  if (hits.length || bodyHit.length) {
    console.log(`\n● ${a.title.slice(0, 70)}`);
    for (const h of hits) console.log(`   [REFS] ${h}`);
    for (const h of bodyHit) console.log(`   [BODY] …${h}`);
  }
}
await db.$disconnect();
