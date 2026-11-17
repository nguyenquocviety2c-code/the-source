// ts-img-refpolicy.mjs — bổ sung referrerpolicy="no-referrer" (+loading="lazy")
// cho img trong mọi bài Blogger. Lý do: pomf2.lain.la chặn đúng referer
// *.blogspot.com (connection reset) nhưng serve đầy đủ khi KHÔNG có referer —
// trình duyệt chỉ cần không gửi Referer là ảnh load (đã verify trong Chromium).
// Idempotent: img đã có referrerpolicy thì bỏ qua.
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
  const q = new URLSearchParams({ maxResults: '100', fetchBodies: 'true', fields: 'items(id,title,content,status),nextPageToken' });
  ['live', 'draft', 'scheduled'].forEach((s) => q.append('status', s));
  if (pageToken) q.set('pageToken', pageToken);
  const j = await api(`posts?${q}`);
  posts.push(...(j.items || []));
  pageToken = j.nextPageToken;
} while (pageToken);

let patched = 0;
for (const p of posts) {
  let content = p.content || '';
  let n = 0;
  // mọi <img …> chưa có referrerpolicy → thêm sau <img
  content = content.replace(/<img\b(?![^>]*\breferrerpolicy\b)/gi, () => { n++; return '<img referrerpolicy="no-referrer" loading="lazy"'; });
  if (!n) continue;
  await api(`posts/${p.id}/?fields=id`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'blogger#post', id: p.id, content }),
  });
  patched++;
  console.log(`  PATCHED ${p.title.slice(0, 55)} — ${n} img`);
}
console.log(`DONE: ${patched}/${posts.length} bài đã thêm referrerpolicy`);
