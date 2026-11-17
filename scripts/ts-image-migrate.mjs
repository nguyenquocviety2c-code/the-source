// ts-image-migrate.mjs — Vá ảnh toàn bộ bài live Blogger (fix 17/11, phiên bản 2)
//
// VẤN ĐỀ: ảnh nhúng data URI (base64) làm bài nặng 130–715KB →
//   (a) Blogger cắt số bài hiển thị trên mỗi trang xuống 1 (cap ~256KB dữ liệu
//       trang — pager vẫn ghi max-results=7 nhưng chỉ render được 1 card);
//   (b) feed bị cắt (xin 10 được 6, ~2MB);
//   (c) data URI bị stripper ở một số context xem (app/webview) → chỗ ảnh chỉ
//       còn placeholder "IMG".
// GIẢI PHÁP: upload ảnh gốc (đúng byte đã đăng) lên pomf2.lain.la (host ẩn danh,
//   giữ file dài hạn, đã verify byte-đối-byte) rồi thay data URI bằng URL thật.
//   Bài co lại còn ~30KB → Blogger render đủ 7 bài/trang, ảnh load mọi context.
//
// AN TOÀN:
//   - Backup TOÀN BỘ content gốc 16 bài vào db/blogger-backup-<ts>.json TRƯỚC khi vá.
//   - Dùng posts.patch — chỉ đụng content, giữ nguyên tiêu đề / nhãn / URL / ngày.
//   - Manifest db/image-host-manifest.json (hash → URL): chạy lại không upload trùng.
//   - Ảnh nào upload lỗi → giữ nguyên data URI (bài không hỏng).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);

// lain.la: undici (fetch Node) văng UND_ERR_SOCKET với server này — upload/verify
// qua subprocess curl (đã verify chạy được từ sandbox này, byte-đối-byte khớp).
async function curlJson(args) {
  const { stdout } = await execFileAsync('curl', ['-sS', '--max-time', '90', '-A', 'Mozilla/5.0 (ts-migrate)', ...args], { maxBuffer: 20 * 1024 * 1024 });
  return JSON.parse(stdout);
}
async function curlBytes(url) {
  const { stdout } = await execFileAsync('curl', ['-sS', '--max-time', '90', '-A', 'Mozilla/5.0 (ts-migrate)', url], { maxBuffer: 20 * 1024 * 1024, encoding: 'buffer' });
  return stdout;
}

const PROJECT = '/home/z/my-project';
const env = readFileSync(`${PROJECT}/.env`, 'utf8');
const ev = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim();

const CLIENT_ID = ev('GOOGLE_CLIENT_ID');
const CLIENT_SECRET = ev('GOOGLE_CLIENT_SECRET');
const REFRESH_TOKEN = ev('GOOGLE_REFRESH_TOKEN');
const BLOG_ID = ev('BLOGGER_BLOG_ID');
const MANIFEST_PATH = `${PROJECT}/db/image-host-manifest.json`;

if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN || !BLOG_ID) {
  console.error('MISSING ENV'); process.exit(1);
}

// ── 1) Access token ──────────────────────────────────────────────────────
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    refresh_token: REFRESH_TOKEN, grant_type: 'refresh_token',
  }),
});
const tok = await tokRes.json();
if (!tok.access_token) { console.error('TOKEN_FAIL', JSON.stringify(tok).slice(0, 300)); process.exit(1); }
const AT = tok.access_token;
console.log('TOKEN_OK');

const api = async (path, opts = {}) => {
  const r = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${AT}`, ...(opts.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`API ${path} HTTP ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
  return j;
};

// ── 2) Liệt kê toàn bộ bài (live + draft + scheduled) ────────────────────
const posts = [];
let pageToken = null;
do {
  const q = new URLSearchParams({ maxResults: '100', fetchBodies: 'true', fields: 'items(id,title,labels,content,status,url),nextPageToken' });
  ['live', 'draft', 'scheduled'].forEach((s) => q.append('status', s));
  if (pageToken) q.set('pageToken', pageToken);
  const j = await api(`posts?${q}`);
  posts.push(...(j.items || []));
  pageToken = j.nextPageToken;
} while (pageToken);
console.log(`POSTS: ${posts.length}`);

// ── 3) Thu thập data URI duy nhất theo hash ──────────────────────────────
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const magicExt = (b) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? '.jpg'
  : b[0] === 0x89 && b[1] === 0x50 ? '.png'
  : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 ? '.webp'
  : null;

// manifest sẵn có
let manifest = {};
if (existsSync(MANIFEST_PATH)) {
  try { manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')); } catch { manifest = {}; }
}
const saveManifest = () => writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 1));

// map: dataUri chuỗi đầy đủ (để replace) → { bytes, hash }
const uriMap = new Map();
for (const p of posts) {
  for (const m of (p.content || '').matchAll(/data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)/g)) {
    const uri = m[0];
    if (uriMap.has(uri)) continue;
    const bytes = Buffer.from(m[2], 'base64');
    const ext = magicExt(bytes);
    if (!ext) { console.error(`  SKIP non-image data uri (len ${uri.length})`); continue; }
    uriMap.set(uri, { bytes, hash: sha256(bytes), ext });
  }
}
console.log(`UNIQUE IMAGES: ${uriMap.size}`);
let uploaded = 0, reused = 0;
for (const [uri, info] of uriMap) {
  if (manifest[info.hash]?.url) { reused++; continue; }
  // upload pomf2.lain.la (đặt đuôi theo magic bytes — file .png gốc thực chất là JPEG)
  const tmp = join(tmpdir(), `ts-img-${info.hash.slice(0, 12)}${info.ext}`);
  writeFileSync(tmp, info.bytes);
  let ok = false, lastErr = null;
  for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
    try {
      const mime = info.ext === '.jpg' ? 'image/jpeg' : `image/${info.ext.slice(1)}`;
      const j = await curlJson(['-F', `files[]=@${tmp};type=${mime}`, 'https://pomf2.lain.la/upload.php']);
      const url = j?.files?.[0]?.url;
      if (!j?.success || !url) throw new Error(`upload resp: ${JSON.stringify(j).slice(0, 120)}`);
      // verify byte-đối-byte
      const backBytes = await curlBytes(url);
      if (sha256(backBytes) !== info.hash) throw new Error(`verify HASH MISMATCH (${backBytes.length}B)`);
      manifest[info.hash] = { url, ext: info.ext.slice(1), size: info.bytes.length, host: 'pomf2.lain.la', at: new Date().toISOString() };
      ok = true; uploaded++;
      console.log(`  UPLOADED ${info.hash.slice(0, 10)} (${(info.bytes.length / 1024).toFixed(0)}KB) → ${url}`);
    } catch (e) {
      lastErr = e.message;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (!ok) console.error(`  UPLOAD FAILED ${info.hash.slice(0, 10)}: ${lastErr} → giữ data URI`);
  saveManifest();
}
console.log(`UPLOADS: mới ${uploaded}, tái dùng manifest ${reused}`);

// ── 4) Backup toàn bộ content gốc TRƯỚC khi vá ───────────────────────────
const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupPath = `${PROJECT}/db/blogger-backup-${ts}.json`;
writeFileSync(backupPath, JSON.stringify(posts.map(({ id, title, labels, content, status, url }) => ({ id, title, labels, content, status, url })), null, 1));
console.log(`BACKUP: ${backupPath} (${posts.length} bài)`);

// ── 5) Vá từng bài: data URI → URL (PATCH chỉ đụng content) ──────────────
let patched = 0, skipped = 0;
for (const p of posts) {
  let content = p.content || '';
  let n = 0;
  for (const [uri, info] of uriMap) {
    const url = manifest[info.hash]?.url;
    if (url && content.includes(uri)) {
      content = content.split(uri).join(url);
      n++;
    }
  }
  if (!n) { skipped++; continue; }
  const before = p.content.length, after = content.length;
  try {
    await api(`posts/${p.id}/?fields=id,title`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'blogger#post', id: p.id, content }),
    });
    patched++;
    console.log(`  PATCHED [${p.status}] ${p.title.slice(0, 55)} — ${n} ảnh, ${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(1)}KB`);
  } catch (e) {
    console.error(`  PATCH FAIL ${p.title.slice(0, 50)}: ${e.message}`);
  }
}
console.log(`\nDONE: đã vá ${patched}/${posts.length} bài, bỏ qua ${skipped} (không có data URI)`);
mkdirSync(`${PROJECT}/db`, { recursive: true });
