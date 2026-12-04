// ADAPTER XUẤT BẢN (BB 3.1, 3.9, 4.5, 23.2)
//  Medium (REST chính thức, bài gốc EN) · Blogger (Google API v3, bản dịch VN + canonical trỏ Medium)
//  DRY-RUN LÀ MẶC ĐỊNH: render file vào outbox local + ghi vết — KHÔNG gọi API thật.
//  Live khi TB bật PUBLISH_DRY_RUN=0 sau khi kết nối Google OAuth qua wizard Cài đặt (BB 23.4).
// FIX rà soát 11/2026: Blogger API v3 nhận HTML — chuyển Markdown → HTML bằng marked
//  trước khi đăng (trước đây đăng markdown thô, bài live hiện ký tự # ## [n] thô).
import { db } from "../db"
import { config } from "../config"
import { CATEGORY_LABELS, parseCategories, type CategoryKey } from "@/lib/labels"
import { logAgentRun } from "../agents/llm"
import {
  refreshAccessToken,
  insertBloggerPost,
  getBloggerPost,
  updateBloggerPost,
  hasOAuthClient,
  googleRefreshToken,
  bloggerBlogId,
} from "../blogger/oauth"
import { marked } from "marked"
import { createHash } from "node:crypto"
import fs from "fs/promises"
import path from "path"
import { envVar } from "../env-file"
import { sanitizeArticleMd } from "../article-sanitize"
import { repoRoot } from "../paths"

export type PublishOutcome = {
  platform: "medium" | "blogger"
  dryRun: boolean
  ok: boolean
  remoteId?: string
  canonicalUrl?: string
  renderedFile?: string
  blockedReason?: string
  detail: string
}

// FIX 04/12 (path standalone): outbox publish vào REPO GỐC (sống qua build lại,
// vào git) — trước đây theo cwd rơi vào .next/standalone/db.
const OUTBOX = path.join(repoRoot(), "db", "publish_out")

// Markdown → HTML cho Blogger (API v3 nhận HTML, không nhận markdown).
// marked đồng bộ, không sanitizer cần thiết: nội dung do pipeline sinh + TB duyệt.
// FIX 11/2026 (phát hiện trên bài live P4): <link canonical> được nhúng NGAY ĐẦU
// contentMd là HTML block — CommonMark coi dòng liền sau là tiếp tục của block
// HTML đó nên heading "# ..." KHÔNG được convert → bài live hiện chữ thô
// "# Học máy …". Chèn dòng trống sau thẻ <link> trước khi parse.
function mdToHtml(md: string): string {
  const normalized = md.replace(/(<link\b[^>]*\/?>)[ \t]*\n(?!\n)/g, "$1\n\n")
  return marked.parse(normalized, { async: false, gfm: true, breaks: false })
}

// UI-ILL · BB 28 — origin public cho ảnh nhúng (/images/articles/…) khi ĐĂNG THẬT:
// Medium/Blogger cần URL tuyệt đối; trong app (reader preview) dùng tương đối là đủ.
// PUBLIC_APP_ORIGIN thiếu → trả rỗng → giữ tương đối (dry-run vẫn xem được file local).
function publicAssetOrigin(): string {
  const pinned = envVar("PUBLIC_APP_ORIGIN") || process.env.PUBLIC_APP_ORIGIN || ""
  try {
    const u = new URL(pinned)
    return u.protocol === "https:" ? u.origin : ""
  } catch {
    return ""
  }
}

// Markdown gửi Medium: ](/images/… → ](https://origin/images/…
function absolutizeMdImages(md: string): string {
  const o = publicAssetOrigin()
  return o ? md.replace(/\]\(\/images\//g, `](${o}/images/`) : md
}

// FIX ẢNH LIVE 17/11 (v2 — sau sự cố "blog chỉ hiển thị 1 bài + ảnh chỉ có chữ IMG"):
// data URI base64 làm bài nặng 130–715KB → Blogger cắt số bài mỗi trang xuống 1
// (cap dữ liệu trang), feed bị cắt, và một số context xem (app/webview) strip
// data URI. Chiến lược 3 lớp cho ảnh local /images/articles/…:
//   1) UPLOAD lên pomf2.lain.la (host ẩn danh giữ file dài hạn, không cần key)
//      — upload/verify bằng curl subprocess (undici của Node văng UND_ERR_SOCKET
//      với host này); manifest db/image-host-manifest.json (hash→URL) chống trùng.
//   2) img gắn referrerpolicy="no-referrer" + loading="lazy": lain.la chặn đúng
//      referer *.blogspot.com nhưng serve đầy đủ khi không có referer.
//   3) SAU KHI ĐĂNG: bài được fetch lại để lấy og:image token
//      (lh3.googleusercontent.com/blogger_img_proxy/…=s0) — CDN nhà Google,
//      hotlink vô điều kiện — rồi vá ảnh ĐẦU bài (nguồn card thumbnail của
//      theme, chỗ không gắn được referrerpolicy).
//   Lỗi upload ở tầng nào → rơi về tầng kế (tột cùng: data URI tự chứa).
//   Khi TB kích hoạt R2/CDN riêng (BB lộ trình), chỉ cần đổi hàm uploadToPomf
//   + chạy lại migration theo manifest.
const MIME_BY_EXT: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" }

// FIX 04/12 (path standalone): manifest hash→URL chống upload trùng cũng về repo gốc.
const IMAGE_MANIFEST_PATH = path.join(repoRoot(), "db", "image-host-manifest.json")

type ImageManifest = Record<string, { url: string; host?: string; at?: string }>

async function readImageManifest(): Promise<ImageManifest> {
  try {
    return JSON.parse(await fs.readFile(IMAGE_MANIFEST_PATH, "utf-8")) as ImageManifest
  } catch {
    return {}
  }
}

async function writeImageManifest(m: ImageManifest): Promise<void> {
  await fs.mkdir(path.dirname(IMAGE_MANIFEST_PATH), { recursive: true })
  await fs.writeFile(IMAGE_MANIFEST_PATH, JSON.stringify(m, null, 1), "utf-8")
}

// Upload lên pomf2.lain.la — BẮT BUỘC qua curl subprocess: undici (fetch Node)
// văng UND_ERR_SOCKET với host này (đã đo trên sandbox), curl thì chạy ổn định.
async function uploadToPomf(filePath: string, mime: string): Promise<string> {
  const { execFile } = await import("node:child_process")
  const { promisify } = await import("node:util")
  const execFileAsync = promisify(execFile)
  const { stdout } = await execFileAsync(
    "curl",
    ["-sS", "--max-time", "90", "-A", "Mozilla/5.0 (the-source-publisher)", "-F", `files[]=@${filePath};type=${mime}`, "https://pomf2.lain.la/upload.php"],
    { maxBuffer: 20 * 1024 * 1024 },
  )
  const j = JSON.parse(stdout) as { success?: boolean; files?: Array<{ url?: string }> }
  if (!j?.success || !j?.files?.[0]?.url) throw new Error(`pomf resp: ${stdout.slice(0, 120)}`)
  return j.files[0].url
}

async function imageDataUri(file: string, buf: Buffer): Promise<string> {
  const mime =
    buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
      ? "image/jpeg"
      : buf[0] === 0x89 && buf[1] === 0x50
        ? "image/png"
        : (MIME_BY_EXT[path.extname(file).toLowerCase()] ?? "image/png")
  return `data:${mime};base64,${buf.toString("base64")}`
}

// Thay mọi src /images/articles/… bằng URL host thật (+ referrerpolicy + lazy);
// file thiếu/lỗi upload → data URI tự chứa (fallback tột cùng, bài vẫn render).
async function hostLocalImages(html: string): Promise<string> {
  const imgSrcRe = /src=(["'])([^"']*\/images\/articles\/[^"']+)\1/g
  const manifest = await readImageManifest()
  let changed = false
  const matches = [...html.matchAll(imgSrcRe)]
  for (const m of matches) {
    const src = m[2] as string
    const i = src.indexOf("/images/articles/")
    const rel = src.slice(i) // /images/articles/{slug}/{file}
    // FIX 04/12 (path standalone): đọc ảnh từ repo gốc — illustrator giờ ghi cover
    // ở repo public (không còn trong .next); đọc theo cwd cũ sẽ miss file.
    const file = path.join(repoRoot(), "public", rel)
    try {
      const buf = await fs.readFile(file)
      const hash = createHash("sha256").update(buf).digest("hex")
      let hosted = manifest[hash]?.url
      if (!hosted) {
        // đuôi file theo MAGIC BYTES (illustrator lưu JPEG giả danh .png — 17/17 file)
        const isJpg = buf[0] === 0xff && buf[1] === 0xd8
        const uploadName = file.replace(/\.png$/i, isJpg ? ".jpg" : "")
        if (isJpg && uploadName !== file) await fs.copyFile(file, uploadName)
        const mime = await (async () => {
          const p = uploadName
          return p.endsWith(".jpg") ? "image/jpeg" : ((MIME_BY_EXT[path.extname(p).toLowerCase()] ?? "image/png"))
        })()
        hosted = await uploadToPomf(uploadName, mime)
        manifest[hash] = { url: hosted, host: "pomf2.lain.la", at: new Date().toISOString() }
        changed = true
      }
      const withAttrs = `referrerpolicy="no-referrer" loading="lazy"`
      // thay src (cả nháy đơn lẫn kép) + chèn attr vào img nếu thiếu
      let out = html.split(`src="${src}"`).join(`src="${hosted}"`)
      out = out.split(`src='${src}'`).join(`src='${hosted}'`)
      out = out.replace(new RegExp(`<img((?:(?!referrerpolicy)[^>])*)src=["']${hosted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`), `<img ${withAttrs}$1src="${hosted}"`)
      html = out
    } catch {
      // upload lỗi → fallback data URI (bài không depend host ngoài)
      try {
        const buf = await fs.readFile(file)
        const dataUri = await imageDataUri(file, buf)
        html = html.split(`src="${src}"`).join(`src="${dataUri}"`)
        html = html.split(`src='${src}'`).join(`src='${dataUri}'`)
      } catch {
        // file không tồn tại → giữ URL nguyên vẹn
      }
    }
  }
  if (changed) await writeImageManifest(manifest)
  return html
}

// ── BB 29 — HAI CHẾ ĐỘ XEM EN/VI TRÊN BLOGGER ──────────────────────────
// TB yêu cầu 11/2026: blog có 2 chế độ xem tiếng Anh / tiếng Việt.
//  · Mỗi bài được đăng BẢN EN lẫn bản VI lên Blogger, dán nhãn ngôn ngữ
//    ("English" / "Tiếng Việt") — theme có tab lọc theo nhãn.
//  · Đầu mỗi bài có THANH CHUYỂN NGÔN NGỮ (ts-langbar) trỏ sang bài đối tác.
//  · Bỏ canonical chéo chết (trỏ URL Medium chưa tồn tại — Google có thể
//    bỏ lập chỉ mục bài VI). Canonical EN → Medium chỉ gắn khi bài Medium
//    THẬT SỰ đã đăng (tránh 404); bản VI không gắn canonical chéo ngôn ngữ
//    (SEO chuẩn cho bản dịch là link chéo, không phải canonical).

// Nhãn ngôn ngữ cho 2 chế độ xem (theme lọc theo nhãn này)
const LANG_LABEL = { en: "English", vi: "Tiếng Việt" } as const

// Cờ lĩnh vực hiệu dụng của bài (tab Blogger): ưu tiên cờ TB chỉnh tại Cổng 2,
// thiếu thì rơi về domain đề tài. Mỗi cờ → 1 nhãn EN khớp đúng tab theme:
// Social Sciences / Life Sciences / Applied Sciences / Computer Science.
function effectiveCategories(article: { categories: unknown }, domain: string | null | undefined): CategoryKey[] {
  const cats = parseCategories(article.categories)
  if (cats.length > 0) return cats
  if (domain && (Object.keys(CATEGORY_LABELS) as CategoryKey[]).includes(domain as CategoryKey)) {
    return [domain as CategoryKey]
  }
  return []
}

// Xoá canonical chết nhúng sẵn trong contentMd (bản dịch cũ BB 23.2)
function stripCanonical(md: string): string {
  return md
    .replace(/<!-- canonical: [^\n]* -->\n?/g, "")
    .replace(/<link rel="canonical"[^>]*\/?>\n?/g, "")
    .trim()
}

// Thanh chuyển ngôn ngữ nhúng đầu bài — theme Blogger style qua .ts-langbar
function langbarHtml(selfLang: "en" | "vi", otherUrl: string | null): string {
  if (!otherUrl) return ""
  const text = selfLang === "vi" ? "Read this article in English" : "Đọc bài này bằng tiếng Việt"
  return (
    `<div class="ts-langbar" role="navigation" aria-label="Ngôn ngữ">` +
    `<span class="ts-langbar-tag">${selfLang === "vi" ? "Ngôn ngữ" : "Language"}</span>` +
    `<a class="ts-langbar-link" href="${otherUrl}">${text} →</a>` +
    `</div>\n\n`
  )
}

// Tìm bài đối tác (ngôn ngữ kia) ĐÃ đăng blogger — trả url + remoteId để vá langbar
async function bloggerCounterpart(article: {
  id: string
  lang: string
  parentArticleId: string | null
}): Promise<{ articleId: string; url: string | null; remoteId: string | null } | null> {
  let counterpartId: string | null = null
  if (article.lang === "vi" && article.parentArticleId) {
    counterpartId = article.parentArticleId
  } else if (article.lang === "en") {
    const child = await db.article.findFirst({ where: { parentArticleId: article.id, lang: "vi" }, select: { id: true } })
    counterpartId = child?.id ?? null
  }
  if (!counterpartId) return null
  const sched = await db.publishSchedule.findFirst({
    where: { articleId: counterpartId, platform: "blogger", status: "published" },
  })
  if (!sched) return null
  const url = sched.note?.match(/https?:\/\/\S+/)?.[0] ?? null
  return { articleId: counterpartId, url, remoteId: sched.remoteId }
}

// Canonical EN → Medium chỉ khi bài Medium đã đăng THẬT (canonicalUrl thật)
async function liveMediumCanonical(rootArticleId: string): Promise<string | null> {
  const s = await db.publishSchedule.findFirst({
    where: { articleId: rootArticleId, platform: "medium", status: "published", canonicalUrl: { not: null } },
  })
  return s?.canonicalUrl ?? null
}

// Bỏ <h1> đứng ngay đầu thân bài — Blogger đã hiển thị tiêu đề bài (post title)
// là h1 riêng, giữ lại h1 trong content sẽ làm bài live hiện tiêu đề 2 lần.
function stripLeadingH1(html: string): string {
  return html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, "")
}

// HTML thân bài (bỏ canonical chết + h1 trùng, ảnh upload lên host thật — FIX 17/11 v2)
// SANITIZE 17/11 (chỉ thị TB): bỏ caption ảnh AI + mục AI disclosure trước khi render
// — tầng phòng thủ cuối cùng, bài live không bao giờ chứa 2 phần này dù DB còn sót.
// FIX 23/11: lột thêm fence "```markdown" wrapper — bài bọc fence sẽ thành 1 khối
// <pre><code> khổng lồ trên blog nếu lọt (giữ nguyên mọi lớp cũ bên trong).
async function articleBodyHtml(article: { contentMd: string | null }): Promise<string> {
  return hostLocalImages(stripLeadingH1(mdToHtml(stripCanonical(sanitizeArticleMd(article.contentMd ?? "").contentMd))))
}

// TẦNG 3 (FIX 17/11 v2) — sau khi đăng, đưa ẢNH ĐẦU bài lên Google CDN qua
// og:image token mà Blogger tự sinh khi render trang (lh3.googleusercontent.com/
// blogger_img_proxy/…=s0). CDN nhà Google không chặn referer → thumbnail card
// của theme (data:post.firstImageUrl — không gắn được referrerpolicy) load được.
// Best-effort: lỗi bất kỳ → giữ nguyên lain.la (thân bài vẫn hiện nhờ no-referrer).
async function promoteFirstImageToGcdn(args: { accessToken: string; blogId: string; postId: string; postUrl: string }): Promise<string | null> {
  try {
    const pageRes = await fetch(args.postUrl, { headers: { "User-Agent": "Mozilla/5.0" } })
    const html = await pageRes.text()
    const ogm = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/) || html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/)
    const og = ogm?.[1]
    if (!og || !og.includes("blogger_img_proxy")) return null
    const gcdn = `${og.split("=")[0]}=s0`
    // đọc content hiện tại, thay lain.la ĐẦU TIÊN bằng URL Google CDN
    const getRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${args.blogId}/posts/${args.postId}?fields=id,content`, {
      headers: { Authorization: `Bearer ${args.accessToken}` },
    })
    const post = (await getRes.json()) as { id?: string; content?: string }
    if (!getRes.ok || !post.content) return null
    const lain = post.content.match(/https:\/\/pomf2\.lain\.la\/f\/[A-Za-z0-9.]+/)
    if (!lain) return null
    const content = post.content.replace(lain[0], gcdn)
    const patchRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${args.blogId}/posts/${args.postId}/?fields=id`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${args.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "blogger#post", id: args.postId, content }),
    })
    return patchRes.ok ? gcdn : null
  } catch {
    return null
  }
}

// Medium REST: POST https://api.medium.com/v1/posts (Authorization: Bearer <integration token>)
async function mediumLive(input: { title: string; contentMd: string; canonicalUrl?: string }): Promise<{ ok: boolean; remoteId?: string; detail: string }> {
  const token = config.mediumToken
  if (!token) return { ok: false, detail: "MEDIUM_TOKEN chưa cấu hình (BB 23.4)" }
  const userRes = await fetch("https://api.medium.com/v1/me", {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!userRes.ok) return { ok: false, detail: `Medium /me HTTP ${userRes.status}` }
  const userId = ((await userRes.json()) as { data?: { id?: string } }).data?.id
  if (!userId) return { ok: false, detail: "Medium không trả userId" }
  const res = await fetch(`https://api.medium.com/v1/users/${userId}/posts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: input.title,
      contentFormat: "markdown",
      content: input.contentMd,
      tags: ["machine learning", "social science", "research"],
      publish_status: "draft", // TB bấm "1 click UI/bài" để bật paywall Member (BB 10)
    }),
  })
  if (!res.ok) return { ok: false, detail: `Medium posts HTTP ${res.status}: ${(await res.text()).slice(0, 200)}` }
  const json = (await res.json()) as { data?: { id?: string; url?: string } }
  return { ok: true, remoteId: json.data?.id, detail: `Đã đăng Medium: ${json.data?.url ?? json.data?.id}` }
}

export async function publishToMedium(articleId: string): Promise<PublishOutcome> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article) throw new Error("Không tìm thấy bài")
  const platform: "medium" = "medium"
  const dryRun = config.publishDryRun
  if (dryRun) {
    const file = path.join(OUTBOX, `${article.slug}-medium.md`)
    await fs.mkdir(OUTBOX, { recursive: true })
    await fs.writeFile(file, `<!-- DRY-RUN The Source → Medium (EN) -->\n\n${article.contentMd}`, "utf-8")
    await logAgentRun({
      agentRole: "publisher",
      action: "publish_medium_dry_run",
      projectId: article.projectId,
      resultSummary: `Dry-run render ${path.basename(file)} — ${article.title}`,
    })
    return { platform, dryRun: true, ok: true, renderedFile: file, detail: "DRY-RUN: đã render file into outbox, không gọi API Medium" }
  }
  const r = await mediumLive({ title: article.title, contentMd: absolutizeMdImages(sanitizeArticleMd(article.contentMd ?? "").contentMd) })
  await logAgentRun({
    agentRole: "publisher",
    action: "publish_medium_live",
    projectId: article.projectId,
    resultSummary: r.detail,
  })
  return { platform, dryRun: false, ok: r.ok, remoteId: r.remoteId, detail: r.detail }
}

export async function publishToBlogger(articleId: string): Promise<PublishOutcome> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: { parentArticle: true, project: true },
  })
  if (!article) throw new Error("Không tìm thấy bài")
  const platform: "blogger" = "blogger"
  const dryRun = config.publishDryRun
  // BB 29 — đăng CẢ HAI ngôn ngữ: bản EN (gốc) + bản VI (con của bài EN)
  if (article.lang !== "en" && article.lang !== "vi") {
    return { platform, dryRun, ok: false, blockedReason: "unsupported_lang", detail: "Blogger nhận bài EN (gốc) hoặc VI (bản dịch con) — bài này không hợp lệ" }
  }
  if (article.lang === "vi" && !article.parentArticleId) {
    return { platform, dryRun, ok: false, blockedReason: "missing_parent", detail: "Bản VI cần bài cha EN — chưa có" }
  }
  const rootArticleId = article.lang === "vi" ? article.parentArticleId! : article.id
  const mediumCanonical = await liveMediumCanonical(rootArticleId)
  const counterpart = await bloggerCounterpart(article)
  const langbar = langbarHtml(article.lang, counterpart?.url ?? null)
  const html =
    (mediumCanonical && article.lang === "en" ? `<link rel="canonical" href="${mediumCanonical}"/>\n\n` : "") +
    langbar +
    (await articleBodyHtml(article))
  if (dryRun) {
    const file = path.join(OUTBOX, `${article.slug}-blogger.html`)
    await fs.mkdir(OUTBOX, { recursive: true })
    await fs.writeFile(
      file,
      `<!-- DRY-RUN The Source → Blogger (${article.lang === "en" ? "EN — chế độ xem English" : "VI — chế độ xem Tiếng Việt"}) -->\n${html}`,
      "utf-8",
    )
    await logAgentRun({
      agentRole: "publisher",
      action: "publish_blogger_dry_run",
      projectId: article.projectId,
      resultSummary: `Dry-run render ${path.basename(file)} — ${article.title}`,
    })
    return { platform, dryRun: true, ok: true, renderedFile: file, detail: "DRY-RUN: đã render file into outbox, không gọi API Blogger" }
  }
  // Live — cần OAuth (wizard Cài đặt nạp token, BB 23.4)
  if (!hasOAuthClient() || !googleRefreshToken() || !bloggerBlogId()) {
    return { platform, dryRun, ok: false, blockedReason: "not_connected", detail: "Chưa kết nối Google/Blogger — mở Cài đặt → Xuất bản Blogger (BB 23.4)" }
  }
  try {
    const accessToken = await refreshAccessToken()
    const blogId = bloggerBlogId()!
    // Nhãn: thương hiệu + CỜ LĨNH VỰC (mỗi cờ 1 nhãn EN = đúng tab theme lọc) + NGÔN NGỮ.
    // Cờ lấy từ cài đặt TB tại Cổng 2 (nhiều cờ = bài xuất hiện nhiều tab — chủ đề
    // liên ngành vd ML×Xã hội), rơi về domain đề tài khi TB chưa chỉnh.
    const cats = effectiveCategories(article, article.project?.domain)
    const labels = [
      "The Source",
      ...cats.map((k) => CATEGORY_LABELS[k].en),
      LANG_LABEL[article.lang],
    ]
    const post = await insertBloggerPost({ accessToken, blogId, title: article.title, html, labels })
    // Tầng 3 — đưa ảnh đầu bài lên Google CDN cho card thumbnail của theme
    // (best-effort sau 2 giây chờ Blogger render xong trang)
    if (post.url) {
      await new Promise((r) => setTimeout(r, 2000))
      await promoteFirstImageToGcdn({ accessToken, blogId, postId: post.id, postUrl: post.url })
    }
    // Bài đối tác đã đăng TRƯỚC → vá thêm langbar trỏ về bài vừa đăng (BB 29)
    let patched = false
    if (counterpart?.remoteId && post.url) {
      const cpArticle = await db.article.findUnique({ where: { id: counterpart.articleId } })
      if (cpArticle) {
        const cpRootId = cpArticle.lang === "vi" ? cpArticle.parentArticleId! : cpArticle.id
        const cpMediumCanonical = await liveMediumCanonical(cpRootId)
        const cpHtml =
          (cpMediumCanonical && cpArticle.lang === "en" ? `<link rel="canonical" href="${cpMediumCanonical}"/>\n\n` : "") +
          langbarHtml(cpArticle.lang as "en" | "vi", post.url) +
          (await articleBodyHtml(cpArticle))
        try {
          await updateBloggerPost({ accessToken, blogId, postId: counterpart.remoteId, content: cpHtml })
          patched = true
          // HTML đối tác dựng lại từ contentMd (ảnh về lain.la tần 1–2) → nâng
          // lại ảnh đầu lên Google CDN cho card thumbnail của theme.
          if (counterpart.url) {
            await new Promise((r) => setTimeout(r, 2000))
            await promoteFirstImageToGcdn({ accessToken, blogId, postId: counterpart.remoteId!, postUrl: counterpart.url })
          }
        } catch {
          // vá langbar là best-effort — bài chính vẫn đã đăng thành công
        }
      }
    }
    await logAgentRun({
      agentRole: "publisher",
      action: "publish_blogger_live",
      projectId: article.projectId,
      resultSummary: `Đã đăng Blogger (${article.lang === "en" ? "English" : "Tiếng Việt"}): ${post.url ?? post.id}${patched ? " + vá langbar bài đối tác" : ""}`,
    })
    return {
      platform,
      dryRun: false,
      ok: true,
      remoteId: post.id,
      canonicalUrl: mediumCanonical ?? undefined,
      detail: `Đã đăng Blogger (${article.lang === "en" ? "bản EN" : "bản VI"}): ${post.url ?? post.id}${patched ? " — đã vá thanh ngôn ngữ cho bài đối tác" : ""}`,
    }
  } catch (e) {
    return { platform, dryRun: false, ok: false, detail: `Blogger lỗi: ${(e as Error).message.slice(0, 200)}` }
  }
}

export async function isLiveReady(): Promise<{ medium: boolean; blogger: boolean }> {
  return {
    medium: !!config.mediumToken && !config.publishDryRun,
    blogger: hasOAuthClient() && !!googleRefreshToken() && !!bloggerBlogId() && !config.publishDryRun,
  }
}

// ── BB 34 — SYNC LIVE: vá nội dung bài ĐÃ đăng Blogger ────────────────────
// Hoàn cảnh: GLM thỉnh thoảng trượt ngôn ngữ (vd chữ Hán lọt vào bài EN/VI) —
// phát hiện SAU khi bài đã live. Hàm dựng lại HTML y hệt lúc đăng (canonical
// nếu có + langbar + body từ contentMd hiện tại trong DB) rồi update đè post
// Blogger theo remoteId đã lưu trong PublishSchedule.
export async function syncLiveBloggerPost(articleId: string): Promise<PublishOutcome> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: { project: true },
  })
  if (!article) throw new Error("Không tìm thấy bài")
  const platform: "blogger" = "blogger"
  const sched = await db.publishSchedule.findFirst({
    where: { articleId, platform: "blogger", remoteId: { not: null } },
    orderBy: { publishedAt: "desc" },
  })
  if (!sched?.remoteId) {
    return { platform, dryRun: false, ok: false, detail: "Bài chưa từng đăng live (không có remoteId) — dùng publishToBlogger" }
  }
  const rootArticleId = article.lang === "vi" ? article.parentArticleId! : article.id
  const mediumCanonical = await liveMediumCanonical(rootArticleId)
  const counterpart = await bloggerCounterpart(article)
  const html =
    (mediumCanonical && article.lang === "en" ? `<link rel="canonical" href="${mediumCanonical}"/>\n\n` : "") +
    langbarHtml(article.lang, counterpart?.url ?? null) +
    (await articleBodyHtml(article))
  try {
    const accessToken = await refreshAccessToken()
    // BB 34.1 — vá cả TIÊU ĐỀ (tiêu đề dịch lại đúng thuật ngữ — URL Blogger giữ nguyên)
    await updateBloggerPost({ accessToken, blogId: bloggerBlogId()!, postId: sched.remoteId, title: article.title, content: html })
    // Tầng 3 — sync đè lại HTML tần 1–2 (lain.la URL) → cần nâng lại ảnh đầu lên
    // Google CDN (token og:image) để card thumbnail không vỡ sau mỗi lần vá.
    const liveUrl = sched.note?.match(/https?:\/\/\S+/)?.[0]
    if (liveUrl) {
      await new Promise((r) => setTimeout(r, 2000))
      await promoteFirstImageToGcdn({ accessToken, blogId: bloggerBlogId()!, postId: sched.remoteId, postUrl: liveUrl })
    }
    await logAgentRun({
      agentRole: "publisher",
      action: "sync_blogger_live",
      projectId: article.projectId,
      resultSummary: `Đã vá bài live Blogger (${article.lang === "en" ? "EN" : "VI"}): ${article.title.slice(0, 80)}`,
    })
    return {
      platform,
      dryRun: false,
      ok: true,
      remoteId: sched.remoteId,
      detail: `Đã vá bài live Blogger (${article.lang === "en" ? "EN" : "VI"}): ${article.title.slice(0, 80)}`,
    }
  } catch (e) {
    return { platform, dryRun: false, ok: false, detail: `Blogger lỗi khi vá: ${(e as Error).message.slice(0, 200)}` }
  }
}
