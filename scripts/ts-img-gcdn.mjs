// ts-img-gcdn.mjs — Bước cuối vá ảnh: đưa ẢNH ĐẦU MỖI BÀI (nguồn card thumbnail
// + og:image của theme) lên Google CDN qua token blogger_img_proxy.
//
// Hoàn cảnh: pomf2.lain.la chặn referer *.blogspot.com → ảnh trong THÂN bài đã
// load được nhờ referrerpolicy="no-referrer", NHƯNG thumbnail card trên trang
// danh sách do THEME tự render (data:post.firstImageUrl) — không gắn được attr
// đó → vẫn vỡ. Blogger tự sinh token proxy Google CDN (lh3.googleusercontent.com/
// blogger_img_proxy/AEn0k_…) cho og:image mỗi bài — token này hotlink vô điều
// kiện (chính sidebar blog đang load ảnh 72px từ domain này). Chiến thuật:
//   1) Fetch trang live của từng bài → lấy og:image token (token per-image,
//      EN/VI dùng chung ảnh cover sẽ ra cùng token)
//   2) Build URL full-size: <token>=s0 (đã verify: JPEG đúng kích thước gốc)
//   3) THAY ẢNH ĐẦU TIÊN trong content bằng URL Google CDN (các ảnh giữa bài
//      giữ lain.la + no-referrer — đã load tốt)
//   4) PATCH content — firstImageUrl đổi theo → card thumbnail load từ Google CDN.
import { readFileSync, writeFileSync } from 'node:fs';

const PROJECT = '/home/z/my-project';
const env = readFileSync(`${PROJECT}/.env`, 'utf8');
const ev = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim();
const tok = await (await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: ev('GOOGLE_CLIENT_ID'), client_secret: ev('GOOGLE_CLIENT_SECRET'),
    refresh_token: ev('GOOGLE_REFRESH_TOKEN'), grant_type: 'refresh_token',
  }),
})).json();
if (!tok.access_token) { console.error('TOKEN_FAIL'); process.exit(1); }
const AT = tok.access_token;
const BLOG_ID = ev('BLOGGER_BLOG_ID');

const api = async (path, opts = {}) => {
  const r = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/${path}`, {
    ...opts, headers: { Authorization: `Bearer ${AT}`, ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`API ${path} HTTP ${r.status}: ${JSON.stringify(j).slice(0, 150)}`);
  return j;
};

const posts = [];
let pageToken = null;
do {
  const q = new URLSearchParams({ maxResults: '100', fetchBodies: 'true', fields: 'items(id,title,content,status,url),nextPageToken' });
  ['live', 'draft', 'scheduled'].forEach((s) => q.append('status', s));
  if (pageToken) q.set('pageToken', pageToken);
  const j = await api(`posts?${q}`);
  posts.push(...(j.items || []));
  pageToken = j.nextPageToken;
} while (pageToken);
console.log(`POSTS: ${posts.length}`);

// Cache token theo URL lain.la (EN/VI dùng chung cover → khỏi fetch lại)
const tokenCache = new Map();

async function gcdnFor(post) {
  // ảnh lain.la đầu tiên trong bài
  const m = (post.content || '').match(/https:\/\/pomf2\.lain\.la\/f\/[A-Za-z0-9.]+/);
  if (!m) return null;
  const lain = m[0];
  if (tokenCache.has(lain)) return { lain, url: tokenCache.get(lain) };
  // fetch trang live → og:image token
  const page = await fetch(post.url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await page.text();
  const ogm = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/) || html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/);
  const og = ogm?.[1];
  if (!og || !og.includes('blogger_img_proxy')) { console.error(`  no og:image token: ${post.title.slice(0, 40)}`); return { lain, url: null }; }
  const base = og.split('=')[0];
  // verify =s0 serve ảnh thật
  const t = await fetch(`${base}=s0`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const ct = t.headers.get('content-type') || '';
  if (!t.ok || !ct.startsWith('image/')) { console.error(`  =s0 verify fail HTTP ${t.status} ${ct}`); return { lain, url: null }; }
  const url = `${base}=s0`;
  tokenCache.set(lain, url);
  return { lain, url };
}

const report = [];
for (const p of posts) {
  if (!(p.content || '').includes('pomf2.lain.la')) { report.push(`SKIP (không lain) ${p.title.slice(0, 40)}`); continue; }
  const { lain, url } = await gcdnFor(p);
  if (!url) { report.push(`FAIL ${p.title.slice(0, 40)}`); continue; }
  if (p.content.includes(url)) { report.push(`DONE-SỴN ${p.title.slice(0, 40)}`); continue; }
  const content = p.content.replace(lain, url); // chỉ xuất hiện đầu (replace đầu tiên)
  await api(`posts/${p.id}/?fields=id`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'blogger#post', id: p.id, content }),
  });
  report.push(`GCDN ${p.title.slice(0, 45)} — ${lain.slice(24, 40)}… → lh3 token`);
}
console.log(report.join('\n'));
// ghi lại mapping để đối chiếu + migration sau này (Drive/R2)
const map = {};
for (const [lain, url] of tokenCache) map[lain] = url;
writeFileSync(`${PROJECT}/db/image-host-manifest.json`, JSON.stringify(JSON.parse(readFileSync(`${PROJECT}/db/image-host-manifest.json`, 'utf8')), null, 1));
console.log(`\nDONE — token map: ${tokenCache.size} ảnh`);
