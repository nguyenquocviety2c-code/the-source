// ts-blog-audit.mjs — audit blog THE SOURCE trên Blogger:
// 1) Liệt kê toàn bộ bài (live/draft/scheduled) qua API v3
// 2) Soi ảnh mỗi bài: domain src, alt, có phải markdown chưa render, data URI
// 3) Fetch trang chủ blogspot để đếm bài + ảnh thực tế hiển thị
import { readFileSync } from 'node:fs';

const env = readFileSync('/home/z/my-project/.env', 'utf8');
const ev = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim();

const CLIENT_ID = ev('GOOGLE_CLIENT_ID');
const CLIENT_SECRET = ev('GOOGLE_CLIENT_SECRET');
const REFRESH_TOKEN = ev('GOOGLE_REFRESH_TOKEN');
const BLOG_ID = ev('BLOGGER_BLOG_ID');
const BLOG_URL = ev('BLOGGER_BLOG_URL');

if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN) {
  console.error('MISSING_OAUTH', { hasId: !!CLIENT_ID, hasSecret: !!CLIENT_SECRET, hasRefresh: !!REFRESH_TOKEN });
  process.exit(1);
}

// 1) Access token
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    refresh_token: REFRESH_TOKEN, grant_type: 'refresh_token',
  }),
});
const tok = await tokRes.json();
if (!tok.access_token) { console.error('TOKEN_FAIL', JSON.stringify(tok).slice(0, 400)); process.exit(1); }
console.log('TOKEN_OK expires_in=' + tok.expires_in);

// 2) Toàn bộ bài trên blog
const posts = [];
let pageToken = null;
do {
  const q = new URLSearchParams({
    maxResults: '100', fetchBodies: 'true',
    fields: 'items(id,title,status,published,updated,url,content),nextPageToken',
  });
  ['live', 'draft', 'scheduled'].forEach((s) => q.append('status', s));
  if (pageToken) q.set('pageToken', pageToken);
  const r = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/posts?${q}`, {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  const j = await r.json();
  if (!r.ok) { console.error('LIST_FAIL', r.status, JSON.stringify(j).slice(0, 300)); process.exit(1); }
  posts.push(...(j.items || []));
  pageToken = j.nextPageToken;
} while (pageToken);

console.log(`\n=== TỔNG BÀI TRÊN BLOG: ${posts.length} ===`);
for (const p of posts) {
  const html = p.content || '';
  const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const mdImgs = [...html.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map((m) => `![${m[1]}](${m[2].slice(0, 60)}…md)`);
  const srcs = imgTags.map((t) => (t.match(/src=["']([^"']+)["']/i) || [])[1] || '(no-src)');
  const alts = imgTags.map((t) => (t.match(/alt=["']([^"']*)["']/i) || [])[1] ?? '(no-alt)');
  const domains = [...new Set(srcs.map((s) => {
    if (s.startsWith('data:')) return 'DATA-URI';
    try { return new URL(s, 'https://x.invalid').hostname; } catch { return 'RELATIVE?' + s.slice(0, 30); }
  }))];
  console.log(`\n--- [${p.status}] ${p.title}`);
  console.log(`    url: ${p.url}`);
  console.log(`    published: ${p.published || '-'} | content: ${(html.length / 1024).toFixed(1)}KB`);
  console.log(`    <img> tags: ${imgTags.length} | markdown-img chưa render: ${mdImgs.length}`);
  if (mdImgs.length) console.log(`    MD: ${JSON.stringify(mdImgs.slice(0, 3))}`);
  console.log(`    alt values: ${JSON.stringify(alts.slice(0, 6))}`);
  console.log(`    src domains: ${JSON.stringify(domains)}`);
  srcs.slice(0, 4).forEach((s) => console.log(`      src: ${s.slice(0, 110)}`));
}

// 3) Trang chủ blog thực tế
console.log(`\n=== TRANG CHỦ ${BLOG_URL} ===`);
const homeRes = await fetch(BLOG_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (audit)' }, redirect: 'follow' });
const home = await homeRes.text();
console.log(`HTTP ${homeRes.status} | final: ${homeRes.url} | ${(home.length / 1024).toFixed(1)}KB`);
const postLinks = [...new Set([...home.matchAll(/<a[^>]+href=["']([^"']*\/\d{4}\/\d{2}\/[^"']+)["']/g)].map((m) => m[1]))];
console.log(`Link bài (yyyy/mm) trên trang chủ: ${postLinks.length}`);
postLinks.slice(0, 12).forEach((l) => console.log(`  ${l}`));
const homeImgs = [...home.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi)].map((m) => m[1]);
const homeDomains = {};
homeImgs.forEach((s) => {
  const d = s.startsWith('data:') ? 'DATA-URI' : (() => { try { return new URL(s, BLOG_URL).hostname; } catch { return '?'; } })();
  homeDomains[d] = (homeDomains[d] || 0) + 1;
});
console.log(`Ảnh trên trang chủ: ${homeImgs.length} | theo domain: ${JSON.stringify(homeDomains)}`);
const older = /class=["'][^"']*blog-pager[^"']*["']/i.test(home);
console.log(`Có nút "Bài cũ hơn" (pager): ${older}`);
