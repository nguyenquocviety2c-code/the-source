// VÁ ẢNH LIVE 25/11 — cover bài "why-llm-generated..." (BÀI ĐÃ PUBLISH) đang chứa
// CHỮ TRUNG (VLM xác nhận "Chinese journal title above") — chỉ thị TB: ảnh không
// được dùng chữ Trung. Luồng: regen cover (prompt mới CỤ THỂ + cấm CJK) → QA VLM
// → upload pomf2 → PATCH 2 bài Blogger live (EN + VI) đổi src ảnh ĐẦU → đợi Blogger
// re-render → tái khuyến og:image sang Google CDN (đúng tầng 3 luồng publish gốc).
import ZAI from "z-ai-web-dev-sdk"
import fs from "fs/promises"
import { readFileSync } from "fs"
import { createHash } from "crypto"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

// Nap env từ file (shell có thể lẫn DATABASE_URL=file: cũ)
for (const p of [".env", ".env.local"]) {
  try {
    for (const line of readFileSync(p, "utf-8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)\s*$/)
      if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "")
    }
  } catch { /* bỏ qua */ }
}

const SLUG = "why-llm-generated-document-embeddings-outperform-direct-question-embeddings-in-r"
const IMG_DIR = `public/images/articles/${SLUG}`
const NEW_ALT = "A magnifying glass over a closed book and a small card on a library table"
const CONCEPTS = [
  "A large closed hardcover book and a small plain card lying side by side on a library table, a glowing magnifying glass hovering above them",
  "A person at a library table examining a thick closed book through a large magnifying glass",
  "A tiny glowing card floating beside a tall stack of closed books on a wooden desk",
]
const STYLE_SUFFIX =
  ". Editorial illustration for a machine learning and social science research publication: " +
  "depict the CONCRETE scene described above with specific recognizable subjects — NOT abstract shapes, NOT generic network or flow metaphors. " +
  "If any text or labels appear in the image, they must be short, clear ENGLISH words only — " +
  "absolutely NO Chinese characters, NO Japanese kana, NO Korean hangul, no garbled pseudo-text. " +
  "No fabricated charts, graphs, axes or numeric data figures. " +
  "Muted academic palette of deep teal, ink navy and warm cream, clean geometric composition, " +
  "soft depth of field, subtle paper grain, premium magazine quality. " +
  "画面若出现文字，必须是简短清晰的英文；绝对禁止中文汉字、日文假名、韩文谚文。"

const zai = await ZAI.create()

async function qaImage(b64: string): Promise<{ ok: boolean; reason?: string }> {
  const res = await zai.chat.completions.createVision({
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "You are QA-checking an AI-generated editorial illustration for a research publication. " +
              "FAIL it if: (1) ANY Chinese characters, Japanese kana or Korean hangul appear anywhere in the image, " +
              "(2) garbled or unreadable pseudo-text, (3) obviously broken/distorted geometry, " +
              "(4) it looks like a fake chart or data figure with fabricated numbers. " +
              "Short readable ENGLISH labels are acceptable. " +
              'Answer ONLY JSON {"ok": true} or {"ok": false, "reason": "<short reason>"}',
          },
          { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: "disabled" },
  })
  const raw = res.choices[0]?.message?.content ?? ""
  return JSON.parse(raw.replace(/```json|```/g, "").trim())
}

// ── 1) REGEN cover ──
let b64: string | undefined
outer: for (const concept of CONCEPTS) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt =
      concept + STYLE_SUFFIX +
      (attempt > 1 ? " Render a clean concrete scene matching the description. If any text appears it must be short readable English only — absolutely no Chinese characters. Simple uncluttered composition." : "")
    try {
      console.log(`REGEN cover · "${concept.slice(0, 50)}…" · lượt ${attempt}…`)
      const res = await zai.images.generations.create({ prompt, size: "1472x736" })
      const b = res.data?.[0]?.base64
      if (!b) { console.log("  API trả rỗng"); continue }
      const qa = await qaImage(b)
      console.log(`  QA: ${JSON.stringify(qa)}`)
      if (qa.ok) { b64 = b; break outer }
    } catch (e) {
      console.log(`  LỖI: ${String((e as Error).message).slice(0, 100)}`)
    }
  }
}
if (!b64) { console.log(">>> KHÔNG regen được — DỪNG, không đụng bài live"); process.exit(1) }
const buf = Buffer.from(b64, "base64")
await fs.writeFile(`${IMG_DIR}/cover.png`, buf)
const isJpg = buf[0] === 0xff && buf[1] === 0xd8
if (isJpg) await fs.writeFile(`${IMG_DIR}/cover.jpg`, buf)
else await fs.rm(`${IMG_DIR}/cover.jpg`, { force: true }) // xoá bản jpg giả danh cũ nếu có
console.log(`cover.png đã ghi đè (${buf.length} bytes, ${isJpg ? "JPEG" : "PNG"})`)

// ── 2) UPLOAD pomf2 ──
const uploadName = `${IMG_DIR}/cover.${isJpg ? "jpg" : "png"}`
const { stdout } = await execFileAsync(
  "curl",
  ["-sS", "--max-time", "90", "-A", "Mozilla/5.0 (the-source-publisher)", "-F", `files[]=@${uploadName};type=${isJpg ? "image/jpeg" : "image/png"}`, "https://pomf2.lain.la/upload.php"],
  { maxBuffer: 20 * 1024 * 1024 },
)
const j = JSON.parse(stdout) as { success?: boolean; files?: Array<{ url?: string }> }
if (!j?.success || !j?.files?.[0]?.url) { console.log(`pomf resp lỗi: ${stdout.slice(0, 120)}`); process.exit(1) }
const newUrl = j.files[0].url
console.log("pomf2 URL mới:", newUrl)

// cập nhật manifest (hash mới → URL mới)
const hash = createHash("sha256").update(buf).digest("hex")
const MANIFEST = "db/image-host-manifest.json"
const m = JSON.parse(readFileSync(MANIFEST, "utf-8"))
m[hash] = { url: newUrl, host: "pomf2.lain.la", at: new Date().toISOString() }
await fs.writeFile(MANIFEST, JSON.stringify(m, null, 1))
console.log("manifest đã cập nhật")

// ── 3) PATCH 2 bài live ──
const { PrismaClient } = await import("@prisma/client")
process.env.DATABASE_URL ||= readFileSync(".env", "utf-8").match(/^DATABASE_URL=(.*)$/m)![1].trim()
const db = new PrismaClient()
const arts = await db.article.findMany({ where: { slug: { startsWith: SLUG } }, select: { id: true, slug: true, lang: true, contentMd: true } })
const posts = await db.publishSchedule.findMany({ where: { articleId: { in: arts.map((a) => a.id) }, platform: "blogger", status: "published", remoteId: { not: null } }, select: { articleId: true, remoteId: true } })

const clientId = process.env.GOOGLE_CLIENT_ID!
const clientSecret = process.env.GOOGLE_CLIENT_SECRET!
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN!
const blogId = process.env.BLOGGER_BLOG_ID!

const tokRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
})
const tok = (await tokRes.json()) as { access_token?: string }
if (!tok.access_token) { console.log("LỖI token Google:", JSON.stringify(tok).slice(0, 150)); process.exit(1) }
const at = tok.access_token
console.log("Access token: OK")

for (const p of posts) {
  const art = arts.find((a) => a.id === p.articleId)!
  const postId = p.remoteId!
  // GET nội dung + url bài live
  const getRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${postId}?fields=id,content,url`, {
    headers: { Authorization: `Bearer ${at}` },
  })
  const post = (await getRes.json()) as { content?: string; url?: string }
  if (!getRes.ok || !post.content) { console.log(`[${art.lang}] GET lỗi HTTP ${getRes.status}`); continue }
  const firstImg = post.content.match(/<img[^>]*src="([^"]+)"/)
  if (!firstImg) { console.log(`[${art.lang}] không tìm img đầu — SKIP`); continue }
  const oldSrc = firstImg[1]
  console.log(`[${art.lang}] ảnh đầu hiện: ${oldSrc.slice(0, 90)}…`)
  // PATCH đè src ảnh đầu bằng URL pomf mới (giữ nguyên attrs xung quanh)
  const content1 = post.content.replace(oldSrc, newUrl)
  const patch1 = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${postId}/?fields=id`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "blogger#post", id: postId, content: content1 }),
  })
  if (!patch1.ok) { console.log(`[${art.lang}] PATCH 1 lỗi HTTP ${patch1.status}`); continue }
  console.log(`[${art.lang}] PATCH 1 OK — ảnh đầu đã đổi sang URL mới`)
  // alt text DB cũng cập nhật cho khớp ảnh mới
  const altLine = (art.contentMd ?? "").split("\n").find((l) => l.includes(`](${SLUG}/cover.`))
  if (altLine) {
    const newLine = `![${NEW_ALT}](/images/articles/${SLUG}/cover.png)`
    await db.article.update({ where: { id: art.id }, data: { contentMd: (art.contentMd ?? "").replace(altLine, newLine) } })
    console.log(`[${art.lang}] alt cover trong DB đã cập nhật`)
  }
  // đợi Blogger re-render og:image rồi khuyến sang Google CDN (tầng 3 luồng gốc)
  await new Promise((r) => setTimeout(r, 4000))
  const pageRes = await fetch(post.url!, { headers: { "User-Agent": "Mozilla/5.0" } })
  const html = await pageRes.text()
  const ogm = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/) || html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/)
  const og = ogm?.[1]
  if (!og || !og.includes("blogger_img_proxy") || og === oldSrc) {
    console.log(`[${art.lang}] og:image chưa re-render (${og ? "giống cũ" : "không có"}) — giữ pomf URL (no-referrer vẫn hiện)`)
    continue
  }
  const gcdn = `${og.split("=")[0]}=s0`
  const patch2 = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${postId}/?fields=id`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "blogger#post", id: postId, content: content1.replace(newUrl, gcdn) }),
  })
  console.log(`[${art.lang}] PATCH 2 (Google CDN) ${patch2.ok ? "OK: " + gcdn.slice(0, 60) : "LỖI HTTP " + patch2.status}`)
}
await db.$disconnect()
console.log("HOÀN TẤT")
process.exit(0)
