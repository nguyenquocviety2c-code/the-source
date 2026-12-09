// THE SOURCE — XUẤT BẢN THẢO SÁCH (09/12/2026) — nút xuất kèm trình biên tập:
//   · PDF   — dựng HTML in (khổ 15.5×23.5cm, serif, ngắt chương) → soffice headless
//   · EPUB  — đóng gói EPUB 3 bằng zip tự viết (mimetype stored đầu tiên, OPF + nav)
//   · Leanpub — ZIP manuscript/ Markua: Book.txt + từng chương một file .md
// Theo ngôn ngữ cuốn sách (Book.lang · TB chỉ thị 09/12: sách RAG dùng bản EN):
// sách EN → nội dung bài là bản gốc EN, nhãn in là tiếng Anh (Chapter/Contents/
// Preface/…), dc:language=en, dc:creator = tác giả; sách VI giữ nhãn như trước.
// Heading bài được hạ sâu 1 bậc để lồng vào chương (chương = h1, bài = h2).
import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { marked } from "marked"
import sharp from "sharp"
import { repoRoot } from "@/lib/paths"
import { makeZip, type ZipEntry } from "@/lib/zip"
import { compileManuscriptFull, type CompiledBook, type CompiledChapter } from "@/lib/book-manuscript"
import type { ManuscriptSourceRef } from "@/lib/types"

export type ExportFormat = "pdf" | "epub" | "leanpub"

// ── Gói nhãn in theo ngôn ngữ sách ──────────────────────────────────────────
export type PrintPack = {
  chapterWord: string // "Chương" | "Chapter"
  tocTitle: string // "Mục lục" | "Contents"
  draftNote: string // "Bản thảo biên tập" | "Editing draft"
  sourcesTitle: string // "Nguồn trích dẫn" | "Sources Cited"
  retracted: string // "RÚT HỒI" | "RETRACTED"
  articles: string // "bài" | "articles"
  chapters: string // "chương" | "chapters"
  words: string // "từ" | "words"
  htmlLang: "vi" | "en"
  dateVN: string // ngày xuất hiển thị theo ngôn ngữ
}

function printPack(b: CompiledBook): PrintPack {
  const en = b.book.lang === "en"
  return {
    chapterWord: en ? "Chapter" : "Chương",
    tocTitle: en ? "Contents" : "Mục lục",
    draftNote: en ? "Editing draft" : "Bản thảo biên tập",
    sourcesTitle: en ? "Sources Cited" : "Nguồn trích dẫn",
    retracted: en ? "RETRACTED" : "RÚT HỒI",
    articles: en ? "articles" : "bài",
    chapters: en ? "chapters" : "chương",
    words: en ? "words" : "từ",
    htmlLang: en ? "en" : "vi",
    dateVN: en
      ? new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" })
      : todayVN(),
  }
}

// ── Tiện ích chung ──────────────────────────────────────────────────────────
export function countWords(text: string): number {
  return (text.trim().match(/\S+/g) || []).length
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

// Markdown → HTML (giống luồng đăng Blogger: chèn dòng trống sau thẻ <link>
// để CommonMark không nuốt heading kế tiếp; GFM cho bảng)
function mdToHtml(md: string): string {
  const normalized = md.replace(/(<link\b[^>]*\/?>)[ \t]*\n(?!\n)/g, "$1\n\n")
  return marked.parse(normalized, { async: false, gfm: true, breaks: false })
}

// Bỏ H1 đầu nội dung nếu trùng tiêu đề mục — vì bản in đã tự chèn tiêu đề riêng
// (PDF: h1/h2 · EPUB: h1/h2 · Leanpub: "#"). Tránh lặp "Preface" hai lần khi
// người viết bắt đầu markdown bằng chính tiêu đề mục. So khớp bỏ dấu/khoảng trắng.
export function stripLeadingTitle(md: string, title: string): string {
  const norm = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  const t = norm(title)
  if (!t) return md
  const lines = md.split("\n")
  for (const [i, line] of lines.entries()) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const h1 = /^#\s+(.+)$/.exec(trimmed)
    if (h1 && norm(h1[1]) === t) {
      const rest = lines.slice(i + 1)
      while (rest.length && !rest[0].trim()) rest.shift()
      return rest.join("\n")
    }
    break // dòng không trống đầu tiên không phải H1 trùng → giữ nguyên
  }
  return md
}

// Hạ sâu heading ATX (+1 bậc) để nội dung bài lồng vào chương; bỏ qua fence code
export function shiftHeadings(md: string, delta: number): string {
  const out: string[] = []
  let fence: string | null = null // "`" | "~"
  for (const line of md.split("\n")) {
    if (fence) {
      if (/^\s*(`{3,}|~{3,})\s*$/.test(line) && line.trim().startsWith(fence)) fence = null
      out.push(line)
      continue
    }
    const open = /^(\s*)(`{3,}|~{3,})/.exec(line)
    if (open) {
      fence = open[2].charAt(0)
      out.push(line)
      continue
    }
    const h = /^(\s*)(#{1,6})(\s)/.exec(line)
    if (h) {
      const level = Math.max(1, Math.min(6, h[2].length + delta))
      // giữ nguyên khoảng trắng sau dãy # (h[0] đã ngồm dấu cách đầu tiên)
      out.push(`${h[1]}${"#".repeat(level)}${line.slice(h[1].length + h[2].length)}`)
    } else out.push(line)
  }
  return out.join("\n")
}

// Tên file ASCII an toàn (bỏ dấu tiếng Việt) cho Leanpub
function asciiSlug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
}

function todayVN(): string {
  return new Date().toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  })
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
}

function mimeOf(file: string): string {
  return MIME_BY_EXT[path.extname(file).toLowerCase()] ?? "application/octet-stream"
}

// Đọc ảnh local theo đường dẫn /images/… trong public/ (repo gốc — tồn tại qua build)
function readPublicAsset(publicPath: string): Buffer | null {
  try {
    const file = path.join(repoRoot(), "public", decodeURIComponent(publicPath))
    if (!existsSync(file)) return null
    return readFileSync(file)
  } catch {
    return null
  }
}

// ── Khối "Nguồn trích dẫn" cuối mỗi bài (HTML — PDF/EPUB) ───────────────────
function sourcesHtml(sources: ManuscriptSourceRef[], pack: PrintPack): string {
  if (!sources.length) return ""
  const items = sources.map((s) => {
    const bits: string[] = []
    if (s.claimText) bits.push(`<em>${escapeHtml(s.claimText)}</em>`)
    bits.push(`<strong>${escapeHtml(s.sourceTitle)}</strong>`)
    const meta = [s.venue, s.pubYear ? String(s.pubYear) : null].filter(Boolean).join(" · ")
    if (meta) bits.push(escapeHtml(meta))
    if (s.doiUrl) bits.push(`<a href="${s.doiUrl}">${escapeHtml(s.doi ?? s.doiUrl)}</a>`)
    if (s.retracted) bits.push(`<span class="retracted">${pack.retracted}</span>`)
    return `<li>[${s.citationNo}] ${bits.join(" — ")}</li>`
  })
  return `<div class="sources"><h3>${pack.sourcesTitle}</h3><ol>${items.join("")}</ol></div>`
}

// ── HTML IN (PDF) ───────────────────────────────────────────────────────────
// nhúng ảnh local /images/… thành data URI cho HTML in (soffice không đọc được
// đường dẫn tương đối của app). LibreOffice KHÔNG tôn trọng CSS max-width →
// ảnh to tự nhiên tràn mép — nên ảnh được resize bằng sharp về bề rộng tối đa
// 440px (≈116mm < vùng in 119mm) TRƯỚC khi nhúng; ảnh không tồn tại giữ nguyên.
const PRINT_IMG_MAX_W = 440

async function inlineLocalImages(html: string): Promise<string> {
  const matches = [...html.matchAll(/src="(\/images\/[^"\s]+)"/g)]
  if (!matches.length) return html
  let out = html
  for (const m of matches.reverse()) {
    const p = m[1] as string
    const buf = readPublicAsset(p)
    if (!buf) continue
    let data: Buffer
    try {
      const img = sharp(buf)
      const meta = await img.metadata()
      if (meta.width && meta.width > PRINT_IMG_MAX_W) {
        const isJpeg = /\.jpe?g$/i.test(p)
        data = isJpeg
          ? await img.resize({ width: PRINT_IMG_MAX_W }).jpeg({ quality: 85 }).toBuffer()
          : await img.resize({ width: PRINT_IMG_MAX_W }).png({ compressionLevel: 8 }).toBuffer()
      } else {
        data = buf
      }
    } catch {
      data = buf
    }
    out = out.replace(`src="${p}"`, `src="data:${mimeOf(p)};base64,${data.toString("base64")}"`)
  }
  return out
}

function chapterPrintHtml(ch: CompiledChapter, pack: PrintPack): string {
  const parts: string[] = []
  parts.push(`<h1 class="chapter">${pack.chapterWord} ${ch.number} — ${escapeHtml(ch.title)}</h1>`)
  // chương đã biên tập TRỌN → in liền mạch một khối (không tách từng bài,
  // không khối nguồn rời — trích dẫn nằm trong References của sách)
  if (ch.body) {
    parts.push(mdToHtml(stripLeadingTitle(ch.body, ch.title)))
    return parts.join("\n")
  }
  if (ch.lead) parts.push(mdToHtml(stripLeadingTitle(ch.lead, ch.title)))
  ch.articles.forEach((a, i) => {
    parts.push(`<h2 class="article">${ch.number}.${i + 1} · ${escapeHtml(a.displayTitle)}</h2>`)
    parts.push(mdToHtml(shiftHeadings(stripLeadingTitle(a.contentMd, a.displayTitle), 1)))
    parts.push(sourcesHtml(a.sources, pack))
  })
  return parts.join("\n")
}

async function buildPrintHtml(b: CompiledBook): Promise<string> {
  const pack = printPack(b)
  const author = b.book.author ?? "The Source"
  // ảnh bìa nhúng thẳng data URI (không qua inlineLocalImages) — resize riêng
  // về 300px (≈79mm) vì LibreOffice bỏ max-width CSS
  let coverImg: Buffer | null = b.book.coverImage ? readPublicAsset(b.book.coverImage) : null
  if (coverImg) {
    try {
      const meta = await sharp(coverImg).metadata()
      if (meta.width && meta.width > 300) {
        coverImg = await sharp(coverImg).resize({ width: 300 }).png({ compressionLevel: 8 }).toBuffer()
      }
    } catch {
      /* giữ nguyên nếu sharp lỗi */
    }
  }
  const coverImgTag = coverImg
    ? `<img class="cover-img" src="data:${mimeOf(b.book.coverImage!)};base64,${coverImg.toString("base64")}" alt="${escapeHtml(b.book.title)}"/>`
    : ""
  const statsLine = `${b.stats.chapterCount} ${pack.chapters} · ${b.stats.articleCount} ${pack.articles} · ${b.stats.totalWords.toLocaleString("vi-VN")} ${pack.words}`
  const tocEntries: string[] = []
  if (b.front) tocEntries.push(`<li>${escapeHtml(b.front.title)}</li>`)
  for (const ch of b.chapters) {
    // chương biên tập trọn → mục lục chỉ chương (chương rời mới liệt kê số bài)
    const count = ch.body ? "" : ` <em>(${ch.articles.length} ${pack.articles})</em>`
    tocEntries.push(`<li><strong>${pack.chapterWord} ${ch.number} — ${escapeHtml(ch.title)}</strong>${count}</li>`)
  }
  for (const c of b.back) tocEntries.push(`<li>${escapeHtml(c.title)}</li>`)

  const body: string[] = []
  body.push(`<div class="cover">
${coverImgTag}
<h1 class="cover-title">${escapeHtml(b.book.title)}</h1>
${b.book.subtitle ? `<p class="cover-sub">${escapeHtml(b.book.subtitle)}</p>` : ""}
<p class="cover-author">${escapeHtml(author)}</p>
<p class="cover-meta">${pack.draftNote} · ${pack.dateVN}</p>
<p class="cover-stats">${statsLine}</p>
${b.book.description && pack.htmlLang === "vi" ? `<p class="cover-desc">${escapeHtml(b.book.description)}</p>` : ""}
</div>`)
  body.push(`<div class="toc"><h1 class="toc-title">${pack.tocTitle}</h1><ol>${tocEntries.join("")}</ol></div>`)
  if (b.front) body.push(`<div class="front"><h1 class="chapter">${escapeHtml(b.front.title)}</h1>${mdToHtml(stripLeadingTitle(b.front.contentMd, b.front.title))}</div>`)
  for (const ch of b.chapters) body.push(chapterPrintHtml(ch, pack))
  for (const c of b.back) {
    body.push(`<div class="back"><h1 class="chapter">${escapeHtml(c.title)}</h1>${mdToHtml(stripLeadingTitle(c.contentMd, c.title))}</div>`)
  }
  return await inlineLocalImages(`<!DOCTYPE html>
<html lang="${pack.htmlLang}"><head><meta charset="utf-8"/><title>${escapeHtml(b.book.title)} — ${pack.draftNote}</title>
<style>
@page { size: 15.5cm 23.5cm; margin: 20mm 18mm; }
body { font-family: "Liberation Serif", serif; font-size: 10.5pt; line-height: 1.6; color: #111; }
.cover { text-align: center; padding-top: 55mm; page-break-after: always; }
.cover-img { max-width: 72mm; }
.cover-title { font-family: "Liberation Sans", sans-serif; font-size: 21pt; margin: 10pt 0 4pt; }
.cover-sub { font-size: 12pt; color: #444; margin: 0 0 10pt; }
.cover-author { font-family: "Liberation Sans", sans-serif; font-size: 13pt; font-weight: bold; margin: 0 0 16pt; }
.cover-meta { font-size: 10.5pt; margin: 0; }
.cover-stats { font-size: 9.5pt; color: #555; margin: 2pt 0 14pt; }
.cover-desc { font-size: 9.5pt; color: #555; margin: 0 24mm; text-align: left; }
h1 { font-family: "Liberation Sans", sans-serif; font-size: 15pt; page-break-before: always; border-bottom: 0.75pt solid #999; padding-bottom: 3pt; }
h1.toc-title { border-bottom: none; }
h2 { font-family: "Liberation Sans", sans-serif; font-size: 12.5pt; margin-top: 15pt; }
h3 { font-family: "Liberation Sans", sans-serif; font-size: 10.5pt; }
h2, h3 { page-break-after: avoid; }
code { font-family: "Liberation Mono", monospace; font-size: 8.5pt; }
pre { font-family: "Liberation Mono", monospace; font-size: 8.5pt; background: #f4f4f4; border: 0.5pt solid #ddd; padding: 5pt; white-space: pre-wrap; word-wrap: break-word; }
table { border-collapse: collapse; width: 100%; font-size: 9pt; }
td, th { border: 0.5pt solid #bbb; padding: 3pt 5pt; }
img { max-width: 100%; }
a { color: #1a56a0; text-decoration: none; }
blockquote { border-left: 2pt solid #ccc; margin-left: 0; padding-left: 8pt; color: #444; }
.sources { border-top: 0.5pt dotted #999; margin-top: 10pt; font-size: 8.5pt; page-break-inside: avoid; }
.sources h3 { font-size: 9.5pt; margin: 6pt 0 3pt; }
.retracted { color: #b00; font-weight: bold; }
.toc ol { padding-left: 16pt; }
.toc li { margin: 2pt 0; }
</style></head><body>
${body.join("\n")}
</body></html>`)
}

// ── PDF (soffice headless — LibreOffice đọc HTML, xuất PDF; test VN 09/12) ───
const SOFFICE_BIN = existsSync("/usr/bin/soffice") ? "/usr/bin/soffice" : "soffice"

function runSoffice(dir: string, htmlPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const profile = dir.replace(/\\/g, "/")
    const child = spawn(
      SOFFICE_BIN,
      [
        "--headless",
        "--norestore",
        `-env:UserInstallation=file://${profile}/lo`,
        "--convert-to",
        "pdf:writer_pdf_Export",
        "--outdir",
        dir,
        htmlPath,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    )
    let err = ""
    child.stderr?.on("data", (d: Buffer) => (err += d.toString()))
    const timer = setTimeout(() => child.kill("SIGKILL"), 240_000)
    child.on("error", (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on("close", (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`soffice thoát mã ${code}: ${err.slice(0, 300)}`))
    })
  })
}

async function buildPdf(b: CompiledBook): Promise<Buffer> {
  const html = await buildPrintHtml(b)
  const dir = mkdtempSync(path.join(os.tmpdir(), "src-bientap-"))
  try {
    const htmlPath = path.join(dir, "manuscript.html")
    writeFileSync(htmlPath, html, "utf8")
    await runSoffice(dir, htmlPath)
    const pdfPath = path.join(dir, "manuscript.pdf")
    if (!existsSync(pdfPath)) throw new Error("soffice không tạo được file PDF")
    return readFileSync(pdfPath)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// ── EPUB 3 ─────────────────────────────────────────────────────────────────
// HTML của marked → XHTML well-formed: tự đóng thẻ void, escape entity lạ
function xhtmlify(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/&nbsp;/gi, "&#160;")
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
    .replace(/<(img|br|hr|input|meta|link|area|base|col|embed|source|track|wbr)\b([^>]*?)\/?>/gi, (_m, tag, attrs) => `<${tag}${attrs}/>`)
    // ảnh local /images/… → tương đối so với OEBPS/ (file được copy vào zip)
    .replace(/src="(\/images\/[^"]+)"/g, (_m, p) => `src="${String(p).slice(1)}"`)
}

function xhtmlDoc(title: string, body: string, htmlLang: "vi" | "en" = "vi"): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${htmlLang}" xml:lang="${htmlLang}">
<head><title>${escapeHtml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>`
}

const EPUB_CSS = `body { font-family: serif; line-height: 1.6; margin: 0 6%; }
h1 { font-size: 1.45em; margin: 1.6em 0 0.8em; border-bottom: 1px solid #ccc; padding-bottom: 0.25em; }
h2 { font-size: 1.2em; margin-top: 1.5em; }
h3 { font-size: 1.05em; }
pre { background: #f4f4f4; border: 1px solid #ddd; padding: 0.6em; font-size: 0.85em; white-space: pre-wrap; word-wrap: break-word; }
code { font-family: monospace; font-size: 0.9em; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 1px solid #bbb; padding: 0.3em 0.5em; }
img { max-width: 100%; }
blockquote { border-left: 2px solid #ccc; margin-left: 0; padding-left: 0.8em; color: #444; }
.sources { border-top: 1px dotted #999; margin-top: 1.5em; font-size: 0.85em; }
.sources h3 { font-size: 1em; }
.cover { text-align: center; margin-top: 4em; }
.cover-img { max-height: 70%; }
.cover-author { font-weight: bold; font-size: 1.05em; margin: 0.4em 0 0.8em; }
`

const CONTAINER_XML = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`

type EpubSection = { id: string; file: string; title: string; bodyXhtml: string; children: { title: string; href: string }[] }

function buildEpub(b: CompiledBook): Buffer {
  const pack = printPack(b)
  const author = b.book.author ?? "The Source"
  const sections: EpubSection[] = []
  const images = new Map<string, Buffer>() // publicPath → buffer

  const collectImages = (html: string) => {
    for (const m of html.matchAll(/src="(\/images\/[^"]+)"/g)) {
      const p = m[1]
      if (!images.has(p)) {
        const buf = readPublicAsset(p)
        if (buf) images.set(p, buf)
      }
    }
  }

  // ảnh bìa (nếu có) — làm cover của EPUB
  const coverImgPath = b.book.coverImage && readPublicAsset(b.book.coverImage) ? b.book.coverImage : null
  if (coverImgPath) images.set(coverImgPath, readPublicAsset(coverImgPath)!)

  let n = 0
  const push = (title: string, bodyMdHtml: string, children: EpubSection["children"]) => {
    n++
    const file = `s${String(n).padStart(2, "0")}-${asciiSlug(title)}.xhtml`
    sections.push({ id: `s${n}`, file, title, bodyXhtml: bodyMdHtml, children })
  }

  if (b.front) {
    const raw = `<h1>${escapeHtml(b.front.title)}</h1>${mdToHtml(stripLeadingTitle(b.front.contentMd, b.front.title))}`
    collectImages(raw) // phải chạy TRƯỚC xhtmlify (đổi src /images/… → images/…)
    push(b.front.title, xhtmlify(raw), [])
  }
  for (const ch of b.chapters) {
    // chương biên tập TRỌN → một mục lục không con (in liền mạch, không tách bài)
    const children: EpubSection["children"] = []
    const parts: string[] = [`<h1>${pack.chapterWord} ${ch.number} — ${escapeHtml(ch.title)}</h1>`]
    if (ch.body) {
      parts.push(mdToHtml(stripLeadingTitle(ch.body, ch.title)))
    } else {
      if (ch.lead) parts.push(mdToHtml(stripLeadingTitle(ch.lead, ch.title)))
      ch.articles.forEach((a, i) => {
        children.push({ title: `${ch.number}.${i + 1} · ${a.displayTitle}`, href: "" }) // href điền sau khi biết file
        parts.push(`<h2>${ch.number}.${i + 1} · ${escapeHtml(a.displayTitle)}</h2>`)
        parts.push(mdToHtml(shiftHeadings(stripLeadingTitle(a.contentMd, a.displayTitle), 1)))
        parts.push(sourcesHtml(a.sources, pack))
      })
    }
    const raw = parts.join("\n")
    collectImages(raw)
    push(`${pack.chapterWord} ${ch.number} — ${ch.title}`, xhtmlify(raw), children)
  }
  for (const c of b.back) {
    const raw = `<h1>${escapeHtml(c.title)}</h1>${mdToHtml(stripLeadingTitle(c.contentMd, c.title))}`
    collectImages(raw)
    push(c.title, xhtmlify(raw), [])
  }
  // cùng một file chứa cả chương → children trỏ tới chính file đó
  for (const s of sections) for (const c of s.children) c.href = s.file

  // ── cover.xhtml ──
  const coverBody = xhtmlify(
    `<div class="cover">${coverImgPath ? `<img class="cover-img" src="${coverImgPath.slice(1)}" alt="${escapeHtml(b.book.title)}"/>` : ""}
<h1>${escapeHtml(b.book.title)}</h1>
${b.book.subtitle ? `<h2>${escapeHtml(b.book.subtitle)}</h2>` : ""}
<p class="cover-author">${escapeHtml(author)}</p>
<p>${pack.draftNote} · ${pack.dateVN}</p>
</div>`,
  )
  const coverXhtml = xhtmlDoc(b.book.title, coverBody, pack.htmlLang)

  // ── nav.xhtml ──
  const navLis: string[] = []
  for (const s of sections) {
    if (s.children.length) {
      const sub = s.children.map((c) => `<li><a href="${s.file}">${escapeHtml(c.title)}</a></li>`).join("")
      navLis.push(`<li><a href="${s.file}">${escapeHtml(s.title)}</a><ol>${sub}</ol></li>`)
    } else {
      navLis.push(`<li><a href="${s.file}">${escapeHtml(s.title)}</a></li>`)
    }
  }
  const navXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${pack.htmlLang}" xml:lang="${pack.htmlLang}">
<head><title>${pack.tocTitle}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<nav epub:type="toc" id="toc"><h1>${pack.tocTitle}</h1><ol>${navLis.join("")}</ol></nav>
</body>
</html>`

  // ── content.opf ──
  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z")
  const imageItems = [...images.entries()].map((p, i) => {
    const id = `img${i}`
    const href = p[0].slice(1) // bỏ "/" đầu — nằm trong OEBPS/
    return `<item id="${id}" href="${href}" media-type="${mimeOf(p[0])}"/>`
  })
  const coverImgItem = coverImgPath
    ? `<item id="cover-image" href="${coverImgPath.slice(1)}" media-type="${mimeOf(coverImgPath)}" properties="cover-image"/>`
    : ""
  const spine = sections.map((s) => `<itemref idref="${s.id}"/>`).join("")
  const manifest = `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
<item id="coverpage" href="cover.xhtml" media-type="application/xhtml+xml"/>
${coverImgItem}
${imageItems.join("\n")}
${sections.map((s) => `<item id="${s.id}" href="${s.file}" media-type="application/xhtml+xml"/>`).join("\n")}`
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="${pack.htmlLang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="pub-id">urn:uuid:${b.book.id}</dc:identifier>
<dc:title>${escapeHtml(b.book.title)}</dc:title>
<dc:language>${pack.htmlLang}</dc:language>
<dc:creator>${escapeHtml(author)}</dc:creator>
${b.book.description && pack.htmlLang === "vi" ? `<dc:description>${escapeHtml(b.book.description)}</dc:description>` : ""}
<meta property="dcterms:modified">${modified}</meta>
${coverImgPath ? `<meta name="cover" content="cover-image"/>` : ""}
</metadata>
<manifest>
${manifest}
</manifest>
<spine>
<itemref idref="coverpage"/>
<itemref idref="nav" linear="no"/>
${spine}
</spine>
</package>`

  const entries: ZipEntry[] = []
  entries.push({ path: "mimetype", data: "application/epub+zip" }) // BẮT BUỘC: đầu tiên + không nén
  entries.push({ path: "META-INF/container.xml", data: CONTAINER_XML })
  entries.push({ path: "OEBPS/content.opf", data: opf })
  entries.push({ path: "OEBPS/nav.xhtml", data: navXhtml })
  entries.push({ path: "OEBPS/style.css", data: EPUB_CSS })
  entries.push({ path: "OEBPS/cover.xhtml", data: coverXhtml })
  for (const s of sections) entries.push({ path: `OEBPS/${s.file}`, data: xhtmlDoc(s.title, s.bodyXhtml, pack.htmlLang) })
  for (const [p, buf] of images) entries.push({ path: `OEBPS/${p.slice(1)}`, data: buf })
  return makeZip(entries)
}

// ── Leanpub (manuscript/ — Book.txt + Markua) ───────────────────────────────
function sourcesMd(sources: ManuscriptSourceRef[], pack: PrintPack): string {
  if (!sources.length) return ""
  const items = sources.map((s) => {
    const bits: string[] = []
    if (s.claimText) bits.push(`*${s.claimText.replace(/[*_]/g, "")}*`)
    bits.push(`**${s.sourceTitle.replace(/[*_]/g, "")}**`)
    const meta = [s.venue, s.pubYear ? String(s.pubYear) : null].filter(Boolean).join(" · ")
    if (meta) bits.push(meta)
    if (s.doiUrl) bits.push(`[${s.doi}](${s.doiUrl})`)
    if (s.retracted) bits.push(pack.retracted)
    return `- [${s.citationNo}] ${bits.join(" — ")}`
  })
  return `### ${pack.sourcesTitle}\n\n${items.join("\n")}\n`
}

function buildLeanpub(b: CompiledBook): Buffer {
  const pack = printPack(b)
  const entries: ZipEntry[] = []
  const bookTxt: string[] = []
  let n = 0
  const addFile = (md: string, label: string) => {
    n++
    const name = `${String(n).padStart(2, "0")}-${asciiSlug(label)}.md`
    entries.push({ path: `manuscript/${name}`, data: md })
    bookTxt.push(name)
  }

  if (b.front) addFile(`# ${b.front.title}\n\n${stripLeadingTitle(b.front.contentMd, b.front.title)}\n`, b.front.title)
  for (const ch of b.chapters) {
    // chương biên tập TRỌN → một file Markua liền mạch (chương rời mới tách từng bài)
    const parts: string[] = [`# ${pack.chapterWord} ${ch.number} — ${ch.title}\n`]
    if (ch.body) {
      parts.push(`${stripLeadingTitle(ch.body, ch.title)}\n`)
    } else {
      if (ch.lead) parts.push(`${stripLeadingTitle(ch.lead, ch.title)}\n`)
      ch.articles.forEach((a, i) => {
        parts.push(`## ${ch.number}.${i + 1} · ${a.displayTitle}\n`)
        parts.push(`${shiftHeadings(stripLeadingTitle(a.contentMd, a.displayTitle), 1)}\n`)
        parts.push(sourcesMd(a.sources, pack))
      })
    }
    addFile(parts.join("\n"), `${pack.chapterWord} ${ch.number} ${ch.title}`)
  }
  for (const c of b.back) addFile(`# ${c.title}\n\n${stripLeadingTitle(c.contentMd, c.title)}\n`, c.title)

  entries.push({ path: "manuscript/Book.txt", data: `${bookTxt.join("\n\n")}\n` })
  entries.push({
    path: "manuscript/README-BIEN-TAP.txt",
    data: `BẢN THẢO BIÊN TẬP — ${b.book.title}
Xuất ngày ${todayVN()} (${todayIso()}) từ The Source.

CẤU TRÚC (Leanpub — Markua):
- manuscript/Book.txt            : danh sách file theo đúng thứ tự cuốn sách (mỗi file
                                   cách nhau một dòng trống = ngắt chương khi build).
- manuscript/NN-ten-muc.md       : từng mục; "#" = chương, "##" = bài, "###" = mục
                                   con; "### ${pack.sourcesTitle}" cuối mỗi bài kèm DOI.
- Ảnh minh hoạ nằm trong repo The Source tại /images/articles/<slug-bài>/... —
  khi đưa lên Leanpub cần upload ảnh vào Dropbox/GitHub của Leanpub rồi đổi
  đường dẫn tương ứng trong file .md.

THÔNG TIN CUỐN SÁCH (tự nhập trong Leanpub Web UI):
- Tiêu đề: ${b.book.title}
- Phụ đề: ${b.book.subtitle ?? "(chưa có)"}
- Tác giả: ${b.book.author ?? "(chưa có — nhập: Nguyễn Quốc Việt)"}
- Mô tả: ${b.book.description ?? "(chưa có)"}
- Thống kê bản thảo: ${b.stats.chapterCount} chương · ${b.stats.articleCount} bài · ${b.stats.totalWords} từ ≈ ${b.stats.estimatedPages} trang.

PHẦN CHƯA VIẾT (để trống theo trình tự biên tập): kiểm tra trong The Source —
module Dự án → Biên tập; các mục trống KHÔNG nằm trong file xuất này.
`,
  })
  return makeZip(entries)
}

// ── ĐIỀU PHỐI XUẤT ─────────────────────────────────────────────────────────
export async function exportBook(
  bookId: string,
  format: ExportFormat,
): Promise<{ filename: string; contentType: string; body: Buffer } | { error: string }> {
  const compiled = await compileManuscriptFull(bookId)
  if (!compiled) return { error: "Không tìm thấy cuốn sách" }
  const hasContent =
    !!compiled.front ||
    compiled.chapters.some((c) => c.articles.length > 0 || c.body.length > 0) ||
    compiled.back.length > 0
  if (!hasContent) {
    return { error: "Sách chưa có nội dung để xuất (chưa có bài nào được gán vào chương)" }
  }
  const base = `${compiled.book.slug}-ban-thao-${todayIso()}`
  try {
    if (format === "pdf") {
      return { filename: `${base}.pdf`, contentType: "application/pdf", body: await buildPdf(compiled) }
    }
    if (format === "epub") {
      return { filename: `${base}.epub`, contentType: "application/epub+zip", body: buildEpub(compiled) }
    }
    return {
      filename: `${base}-leanpub.zip`,
      contentType: "application/zip",
      body: buildLeanpub(compiled),
    }
  } catch (e) {
    return { error: `Xuất ${format} lỗi: ${(e as Error).message}` }
  }
}
