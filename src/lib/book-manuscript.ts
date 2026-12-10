// THE SOURCE — BẢN THẢO BIÊN TẬP SÁCH (09/12/2026 · TB chỉ thị "nút Biên tập")
// Một cuốn sách gồm NHIỀU bài → nội dung rất dài, KHÔNG thể biên tập/toàn bộ
// một lần. Bản thảo dựng TỪNG PHẦN theo đúng trình tự TB yêu cầu: Lời nói đầu →
// từng chương (đoạn mở chương + các bài đã biên tập) → Lời kết · Tham khảo ·
// Phụ lục. Phần CHƯA được viết để trống (không sinh nội dung tự động).
//
// NGUỒN NỘI DUNG THEO NGÔN NGỮ SÁCH (Book.lang · chỉ thị TB 09/12: sách RAG dùng
// PHIÊN BẢN TIẾNG ANH — tên EN, bài dùng bản gốc EN):
//   · lang = "en" → bài trong chương dùng BẢN GỐC EN (contentMd), nhãn mục bằng
//     tiếng Anh (Preface/Chapter… như cuốn sách sẽ xuất).
//   · lang = "vi" → như trước: bản VI (contentVi) nếu có, fallback EN (nhãn VI).
// Khi TB/agent biên tập một mục, bản đã sửa lưu vào bảng BookSection (bản đè) —
// KHÔNG ghi đè Article.contentVi/contentMd: bài đăng blog giữ nguyên, bản in
// sách tách rời khỏi bản blog.
//
// Các hàm chính:
//   manuscriptOutline(bookId)            — cấu trúc mục lục + thống kê (nhẹ, không tải nội dung)
//   manuscriptSectionContent(bookId, key) — nội dung một mục (dùng khi TB mở mục)
//   saveManuscriptSection(bookId, key, md) — lưu bản biên tập của mục
//   deleteManuscriptSection(bookId, key)   — bỏ bản đè → phục hồi nội dung gốc
//   compileManuscriptFull(bookId)          — biên dịch trọn cuốn (cho xuất file)
//
// 09/12/2026 · TB chỉ thị "chương hoàn chỉnh": key body:<chapterId> = nội dung đã
// biên tập TRỌN CHƯƠNG (ghép từ các bài của chương: bỏ ảnh minh hoạ riêng từng bài,
// bỏ References rời từng bài — trích dẫn gộp về References của sách). Chương có body
// trống thì giữ nguyên trình bày lead + từng bài. Chương có body:
//   · outline   → MỘT mục duy nhất (kind "chapter"), không liệt kê lead + bài rời
//   · compile  → articles = [] , lead = "" , body = nội dung đã biên tập
//   · xuất file (PDF/EPUB/Leanpub) → chương in LIỀN MẠCH một khối, không tách bài.
// Bỏ body (DELETE / "Phục hồi nguyên bản") → chương quay về dạng lead + bài rời.
import { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { doiUrl } from "@/lib/research/doi"
import { stripBannedParts } from "@/lib/article-sanitize"
import {
  WORDS_PER_PAGE,
  type ManuscriptBookInfo,
  type ManuscriptResponse,
  type ManuscriptSectionContent,
  type ManuscriptSectionMeta,
  type ManuscriptSourceRef,
  type ManuscriptStats,
} from "@/lib/types"

// ── Khóa mục bản thảo ──────────────────────────────────────────────────────
// preface | conclusion | references | appendix | lead:<chapterId> | body:<chapterId> | article:<articleId>
const KEY_RE = /^(preface|conclusion|references|appendix|lead:[0-9a-f-]{36}|body:[0-9a-f-]{36}|article:[0-9a-f-]{36})$/

export const CUSTOM_LABELS_VI: Record<string, string> = {
  preface: "Lời nói đầu",
  conclusion: "Lời kết",
  references: "Tham khảo",
  appendix: "Phụ lục",
}

export const CUSTOM_LABELS_EN: Record<string, string> = {
  preface: "Preface",
  conclusion: "Conclusion",
  references: "References",
  appendix: "Appendix",
}

// nhãn mục khép sách (preface/conclusion/references/appendix) theo ngôn ngữ cuốn sách
export function labelsFor(lang: string): Record<string, string> {
  return lang === "en" ? CUSTOM_LABELS_EN : CUSTOM_LABELS_VI
}

export function isValidSectionKey(key: string): boolean {
  return KEY_RE.test(key)
}

export function countWords(text: string): number {
  return (text.trim().match(/\S+/g) || []).length
}

// Làm sạch nội dung dùng chung cho bản thảo (giống trình đọc + sanitizer luồng
// đăng: bỏ caption minh hoạ AI, mục "Tuyên bố AI", comment HTML, thẻ canonical
// link, khối script). Idempotent — dùng ở cả ba lượt: hiển thị, lưu, xuất file.
export function cleanForManuscript(raw: string | null | undefined): string {
  const { contentMd } = stripBannedParts((raw ?? "").replace(/\r\n/g, "\n"))
  return contentMd
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .trim()
}

// ── Giải mã khóa mục → thực thể thuộc sách (chặn key lạ/không thuộc sách) ────
type KeyInfo =
  | { kind: "custom"; key: string; label: string }
  | { kind: "lead"; key: string; chapter: { id: string; title: string; order: number } }
  | { kind: "body"; key: string; chapter: { id: string; title: string; order: number } }
  | { kind: "article"; key: string; article: { id: string; chapterId: string | null } }

async function resolveSectionKey(bookId: string, key: string): Promise<KeyInfo | null> {
  if (!isValidSectionKey(key)) return null
  const bookLang = (await db.book.findUnique({ where: { id: bookId }, select: { lang: true } }))?.lang ?? "vi"
  if (key in labelsFor(bookLang)) return { kind: "custom", key, label: labelsFor(bookLang)[key] }
  const [tag, id] = key.split(":")
  if (tag === "lead" || tag === "body") {
    const chapter = await db.chapter.findFirst({ where: { id, bookId }, select: { id: true, title: true, order: true } })
    if (!chapter) return null
    return tag === "lead" ? { kind: "lead", key, chapter } : { kind: "body", key, chapter }
  }
  // article: bài phải đang được gán vào một chương CỦA SÁCH này
  const article = await db.article.findFirst({
    where: { id, chapter: { bookId } },
    select: { id: true, chapterId: true },
  })
  return article ? { kind: "article", key, article } : null
}

// ── Nạp sách + các chương (thứ tự chương: order asc) ─────────────────────────
type BookCore = {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string | null
  domain: string
  coverImage: string | null
  lang: string
  author: string | null
}

function toBookInfo(b: BookCore): ManuscriptBookInfo {
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    subtitle: b.subtitle,
    description: b.description,
    domain: b.domain,
    coverImage: b.coverImage,
    lang: b.lang === "en" ? "en" : "vi",
    author: b.author,
  }
}

async function loadBookWithSections(bookId: string) {
  return db.book.findUnique({ where: { id: bookId }, include: { sections: true } })
}

// thứ tự bài trong chương: chapterOrder (null sau cùng) → createdAt
function sortArticles<T extends { chapterOrder: number | null; createdAt: Date }>(articles: T[]): T[] {
  return [...articles].sort(
    (x, y) =>
      (x.chapterOrder ?? 999) - (y.chapterOrder ?? 999) ||
      x.createdAt.getTime() - y.createdAt.getTime(),
  )
}

// outline — KHÔNG tải contentVi/contentMd (chỉ meta; biết "có VI" qua mapHasVi)
async function loadChaptersMeta(bookId: string) {
  const chapters = await db.chapter.findMany({
    where: { bookId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: {
      articles: {
        where: { parentArticleId: null, status: { not: "rejected" } },
        select: {
          id: true,
          slug: true,
          title: true,
          titleVi: true,
          status: true,
          tier: true,
          wordCount: true,
          chapterOrder: true,
          createdAt: true,
        },
      },
    },
  })
  for (const ch of chapters) ch.articles = sortArticles(ch.articles) as typeof ch.articles
  return chapters
}

// biên dịch trọn cuốn — tải đầy đủ nội dung VI/EN + nguồn trích dẫn
async function loadChaptersFull(bookId: string) {
  const chapters = await db.chapter.findMany({
    where: { bookId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: {
      articles: {
        where: { parentArticleId: null, status: { not: "rejected" } },
        include: { sources: { include: { source: true } } },
      },
    },
  })
  for (const ch of chapters) ch.articles = sortArticles(ch.articles) as typeof ch.articles
  return chapters
}

// bảng id → bài có bản VI hoàn chỉnh (contentVi + titleVi) — không tải nội dung
async function mapHasVi(articleIds: string[]): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>()
  if (articleIds.length === 0) return out
  const rows = await db.$queryRaw<{ id: string; hasVi: boolean }[]>(Prisma.sql`
    SELECT id, ("contentVi" IS NOT NULL AND "titleVi" IS NOT NULL) AS "hasVi"
    FROM "Article" WHERE id IN (${Prisma.join(articleIds)})`)
  for (const r of rows) out.set(r.id, r.hasVi)
  return out
}

// chọn nội dung gốc của bài theo ngôn ngữ cuốn sách — trả về (bản dùng + ngôn ngữ)
function pickOriginal(bookLang: string, a: { contentMd: string | null; contentVi: string | null }): {
  content: string
  langUsed: "vi" | "en"
} {
  if (bookLang === "en") return { content: a.contentMd ?? "", langUsed: "en" }
  if (a.contentVi) return { content: a.contentVi, langUsed: "vi" }
  return { content: a.contentMd ?? "", langUsed: "en" }
}

// ── CẤU TRÚC BẢN THẢO (mục lục + thống kê) ─────────────────────────────────
export async function manuscriptOutline(bookId: string): Promise<ManuscriptResponse | null> {
  const book = await loadBookWithSections(bookId)
  if (!book) return null
  const bookLang = book.lang === "en" ? "en" : "vi"
  const labels = labelsFor(bookLang)
  const chapters = await loadChaptersMeta(bookId)
  const overrides = new Map(book.sections.map((s) => [s.key, s]))
  const hasVi = await mapHasVi(chapters.flatMap((c) => c.articles.map((a) => a.id)))

  const sections: ManuscriptSectionMeta[] = []

  const pushCustom = (key: string) => {
    const row = overrides.get(key)
    const content = row?.contentMd ?? ""
    const nonEmpty = content.trim().length > 0
    sections.push({
      key,
      kind: key === "preface" ? "front" : "back",
      label: labels[key],
      chapterIndex: null,
      chapterTitle: null,
      articleIndex: null,
      wordCount: nonEmpty ? countWords(content) : 0,
      status: nonEmpty ? "edited" : "empty",
      langUsed: null,
      hasVi: false,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    })
  }

  pushCustom("preface")
  for (const [ci, ch] of chapters.entries()) {
    // CHƯƠNG HOÀN CHỈNH (TB chỉ thị 09/12): chương đã có bản biên tập trọn
    // (body:<chapterId>) hiển thị thành MỘT mục duy nhất — không còn lead + từng
    // bài rời. Bài gốc vẫn nằm nguyên trong module Dự án làm chất liệu.
    const bodyKey = `body:${ch.id}`
    const bodyRow = overrides.get(bodyKey)
    const bodyContent = bodyRow?.contentMd ?? ""
    if (bodyContent.trim().length > 0) {
      sections.push({
        key: bodyKey,
        kind: "chapter",
        label: bookLang === "en" ? "Full chapter text" : "Toàn văn chương",
        chapterIndex: ci,
        chapterTitle: ch.title,
        articleIndex: null,
        wordCount: countWords(bodyContent),
        status: "edited",
        langUsed: null,
        hasVi: false,
        updatedAt: bodyRow?.updatedAt.toISOString() ?? null,
      })
      continue
    }
    // đoạn mở chương — mục biên tập riêng của TB/agent (ban đầu để trống)
    const leadKey = `lead:${ch.id}`
    const leadRow = overrides.get(leadKey)
    const leadContent = leadRow?.contentMd ?? ""
    const leadNonEmpty = leadContent.trim().length > 0
    sections.push({
      key: leadKey,
      kind: "chapter-lead",
      label: bookLang === "en" ? `Chapter ${ci + 1} opening` : `Đoạn mở chương ${ci + 1}`,
      chapterIndex: ci,
      chapterTitle: ch.title,
      articleIndex: null,
      wordCount: leadNonEmpty ? countWords(leadContent) : 0,
      status: leadNonEmpty ? "edited" : "empty",
      langUsed: null,
      hasVi: false,
      updatedAt: leadRow?.updatedAt.toISOString() ?? null,
    })
    for (const [ai, a] of ch.articles.entries()) {
      const row = overrides.get(`article:${a.id}`)
      const edited = !!(row && row.contentMd.trim().length > 0)
      const vi = hasVi.get(a.id) ?? false
      sections.push({
        key: `article:${a.id}`,
        kind: "article",
        // sách EN dùng đầu bài gốc EN; sách VI ưu tiên đầu bài dịch
        label: bookLang === "en" ? a.title : vi ? (a.titleVi ?? a.title) : a.title,
        chapterIndex: ci,
        chapterTitle: ch.title,
        articleIndex: ai,
        wordCount: edited ? countWords(row!.contentMd) : (a.wordCount ?? 0),
        status: edited ? "edited" : "original",
        langUsed: edited ? null : bookLang === "vi" ? (vi ? "vi" : "en") : null,
        hasVi: vi,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      })
    }
  }
  pushCustom("conclusion")
  pushCustom("references")
  pushCustom("appendix")

  // thống kê: articleCount/publishedCount đếm theo CHẤT LIỆU GỐC của sách (các bài
  // gán trong chương — kể cả chương đã biên tập trọn) — phản ánh tiến độ sản xuất
  // nội dung; editedSections đếm mục đã có bản biên tập (preface/lead/body/custom).
  const articleSections = sections.filter((s) => s.kind === "article")
  const totalWords = sections.reduce((s, x) => s + x.wordCount, 0)
  // FIX CHIA TRANG (TB 10/12): tách bạch từ ĐÃ BIÊN TẬP vs CHẤT LIỆU THÔ — chip
  // thống kê trước đây gộp chung thành "Tổng từ ≈ N trang" gây hiểu lầm.
  const editedWords = sections.filter((s) => s.status === "edited").reduce((s, x) => s + x.wordCount, 0)
  const materialWords = sections
    .filter((s) => s.kind === "article" && s.status === "original")
    .reduce((s, x) => s + x.wordCount, 0)
  const stats: ManuscriptStats = {
    chapterCount: chapters.length,
    articleCount: chapters.reduce((s, c) => s + c.articles.length, 0),
    publishedCount: chapters.reduce(
      (s, c) => s + c.articles.filter((a) => ["published", "scheduled"].includes(a.status)).length,
      0,
    ),
    totalWords,
    estimatedPages: Math.round(totalWords / WORDS_PER_PAGE),
    editedWords,
    editedPages: Math.round(editedWords / WORDS_PER_PAGE),
    materialWords,
    pendingChapters: chapters.filter((ch) => !(overrides.get(`body:${ch.id}`)?.contentMd ?? "").trim()).length,
    editedSections: sections.filter((s) => s.status === "edited").length,
    // sách VI: bài chưa có dịch → bản thảo tạm dùng EN · sách EN: luôn = 0 (chuẩn là EN)
    missingVi: bookLang === "en" ? 0 : articleSections.filter((s) => s.hasVi === false).length,
    bookLang,
    generatedAt: new Date().toISOString(),
  }
  return { book: toBookInfo(book), stats, sections }
}

// ── NỘI DUNG MỘT MỤC ───────────────────────────────────────────────────────
type SourceLink = {
  citationNo: number
  claimText: string | null
  source: {
    doi: string | null
    title: string
    venue: string | null
    pubDate: Date | null
    trustScore: number | null
    retracted: boolean
    sourceKind: string
  }
}

function mapSources(links: SourceLink[]): ManuscriptSourceRef[] {
  return [...links]
    .sort((a, b) => a.citationNo - b.citationNo)
    .map((l) => ({
      citationNo: l.citationNo,
      claimText: l.claimText,
      sourceTitle: l.source.title,
      venue: l.source.venue,
      pubYear: l.source.pubDate?.getUTCFullYear() ?? null,
      doi: l.source.doi,
      doiUrl: doiUrl(l.source.doi),
      trustScore: l.source.trustScore,
      retracted: l.source.retracted,
      sourceKind: l.source.sourceKind,
    }))
}

export async function manuscriptSectionContent(
  bookId: string,
  key: string,
): Promise<ManuscriptSectionContent | null> {
  const info = await resolveSectionKey(bookId, key)
  if (!info) return null
  const book = await loadBookWithSections(bookId)
  if (!book) return null
  const overrides = new Map(book.sections.map((s) => [s.key, s]))

  if (info.kind === "custom" || info.kind === "lead" || info.kind === "body") {
    const row = overrides.get(key)
    const content = cleanForManuscript(row?.contentMd)
    const nonEmpty = content.length > 0
    return {
      key,
      contentMd: content,
      status: nonEmpty ? "edited" : "empty",
      wordCount: nonEmpty ? countWords(content) : 0,
      langUsed: null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      chapter: info.kind === "lead" || info.kind === "body" ? info.chapter : null,
      article: null,
    }
  }

  // mục bài viết: bản đè (nếu có) hoặc nội dung gốc theo ngôn ngữ cuốn sách
  const a = await db.article.findUnique({
    where: { id: info.article.id },
    include: {
      sources: { include: { source: true } },
      chapter: { select: { id: true, title: true, order: true } },
    },
  })
  if (!a) return null
  const row = overrides.get(key)
  const hasVi = !!(a.contentVi && a.titleVi)
  let content: string
  let status: ManuscriptSectionContent["status"]
  let langUsed: ManuscriptSectionContent["langUsed"]
  if (row && row.contentMd.trim().length > 0) {
    content = cleanForManuscript(row.contentMd)
    status = "edited"
    langUsed = null
  } else {
    const picked = pickOriginal(book.lang, a)
    content = cleanForManuscript(picked.content)
    status = "original"
    // sách VI: gắn nhãn bản VI/EN để TB biết đang đọc bản nào · sách EN: EN là chuẩn, không nhãn
    langUsed = book.lang === "en" ? null : picked.langUsed
  }
  const settings = (a.settings as Record<string, unknown> | null) ?? {}
  return {
    key,
    contentMd: content,
    status,
    wordCount: countWords(content),
    langUsed,
    updatedAt: row?.updatedAt.toISOString() ?? null,
    chapter: a.chapter ?? null,
    article: {
      id: a.id,
      slug: a.slug,
      title: a.title,
      displayTitle:
        book.lang === "en" ? a.title : hasVi ? (a.titleVi ?? a.title) : a.title,
      status: a.status,
      tier: a.tier,
      publishedAt: a.publishedAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
      wordCountOriginal: a.wordCount,
      hasVi,
      viEditedByTb: settings.viEditedByTb === true,
      sources: mapSources(a.sources),
    },
  }
}

// ── LƯU BẢN BIÊN TẬP MỘT MỤC ───────────────────────────────────────────────
const MAX_SECTION_CHARS = 2_000_000

export async function saveManuscriptSection(
  bookId: string,
  key: string,
  contentMd: string,
): Promise<{ updatedAt: string; wordCount: number } | { error: string }> {
  const info = await resolveSectionKey(bookId, key)
  if (!info) return { error: "Mục bản thảo không hợp lệ hoặc không thuộc cuốn sách này" }
  if (contentMd.length > MAX_SECTION_CHARS) {
    return { error: "Nội dung mục quá dài (> 2 triệu ký tự)" }
  }
  const saved = await db.bookSection.upsert({
    where: { bookId_key: { bookId, key } },
    create: { bookId, key, contentMd },
    update: { contentMd },
    select: { updatedAt: true },
  })
  return { updatedAt: saved.updatedAt.toISOString(), wordCount: countWords(contentMd) }
}

// ── BỎ BẢN ĐÈ (phục hồi nội dung gốc cho bài) ───────────────────────────────
export async function deleteManuscriptSection(
  bookId: string,
  key: string,
): Promise<{ ok: true } | { error: string }> {
  const info = await resolveSectionKey(bookId, key)
  if (!info) return { error: "Mục bản thảo không hợp lệ hoặc không thuộc cuốn sách này" }
  await db.bookSection.deleteMany({ where: { bookId, key } })
  return { ok: true }
}

// ── BIÊN DỊCH TRỌN CUỐN (cho xuất PDF/EPUB/Leanpub) ─────────────────────────
export type CompiledCustom = { key: string; title: string; contentMd: string }
export type CompiledArticle = {
  id: string
  slug: string
  displayTitle: string
  status: string
  tier: string
  langUsed: "vi" | "en"
  wordCount: number
  contentMd: string
  sources: ManuscriptSourceRef[]
}
export type CompiledChapter = {
  id: string
  title: string
  number: number
  lead: string // đã clean (rỗng nếu chưa viết) — chỉ dùng khi chương CHƯA có body
  body: string // đã clean — chương biên tập TRỌN (có body → articles rỗng, in liền mạch)
  articles: CompiledArticle[]
}
export type CompiledBook = {
  book: ManuscriptBookInfo
  front: CompiledCustom | null // preface (chỉ khi có nội dung)
  chapters: CompiledChapter[]
  back: CompiledCustom[] // conclusion/references/appendix có nội dung
  stats: ManuscriptStats
}

export async function compileManuscriptFull(bookId: string): Promise<CompiledBook | null> {
  const book = await loadBookWithSections(bookId)
  if (!book) return null
  const bookLang = book.lang === "en" ? "en" : "vi"
  const labels = labelsFor(bookLang)
  const chapters = await loadChaptersFull(bookId)
  const overrides = new Map(book.sections.map((s) => [s.key, s]))

  const customOf = (key: string): CompiledCustom | null => {
    const content = cleanForManuscript(overrides.get(key)?.contentMd)
    return content ? { key, title: labels[key], contentMd: content } : null
  }

  let totalWords = 0
  let editedWords = 0
  let materialWords = 0
  let editedSections = 0
  const compiledChapters: CompiledChapter[] = chapters.map((ch, ci) => {
    // CHƯƠNG HOÀN CHỈNH (TB chỉ thị 09/12): chương có body đã biên tập trọn →
    // xuất MỘT khối liền mạch: body thay cho lead + từng bài rời (ảnh minh hoạ
    // riêng từng bài + References rời đã bỏ khi biên tập; trích dẫn nằm trong
    // References của sách).
    const body = cleanForManuscript(overrides.get(`body:${ch.id}`)?.contentMd)
    const hasBody = body.length > 0
    const lead = hasBody ? "" : cleanForManuscript(overrides.get(`lead:${ch.id}`)?.contentMd)
    if (hasBody) editedSections += 1
    else if (lead.length > 0) editedSections += 1
    editedWords += countWords(hasBody ? body : lead)
    const articles: CompiledArticle[] = hasBody
      ? []
      : ch.articles.map((a) => {
          const row = overrides.get(`article:${a.id}`)
          const edited = !!(row && row.contentMd.trim().length > 0)
          const picked = pickOriginal(bookLang, a)
          const langUsed = picked.langUsed
          const contentMd = cleanForManuscript(edited ? row!.contentMd : picked.content)
          const wordCount = countWords(contentMd)
          totalWords += wordCount
          if (edited) {
            editedWords += wordCount
            editedSections += 1
          } else {
            materialWords += wordCount
          }
          return {
            id: a.id,
            slug: a.slug,
            displayTitle: bookLang === "en" ? a.title : langUsed === "vi" ? (a.titleVi ?? a.title) : a.title,
            status: a.status,
            tier: a.tier,
            langUsed,
            wordCount,
            contentMd,
            sources: mapSources(a.sources),
          }
        })
    totalWords += countWords(hasBody ? body : lead)
    return { id: ch.id, title: ch.title, number: ci + 1, lead, body, articles }
  })

  const front = customOf("preface")
  const back = [customOf("conclusion"), customOf("references"), customOf("appendix")].filter(
    (x): x is CompiledCustom => x !== null,
  )
  for (const c of [front, ...back]) {
    const w = countWords(c.contentMd)
    totalWords += w
    editedWords += w
    editedSections += 1
  }

  const allArticles = compiledChapters.flatMap((c) => c.articles)
  const stats: ManuscriptStats = {
    chapterCount: compiledChapters.length,
    // CHẤT LIỆU GỐC của sách (kể cả chương đã biên tập trọn) — tiến độ sản xuất nội dung
    articleCount: chapters.reduce((s, c) => s + c.articles.length, 0),
    publishedCount: chapters.reduce(
      (s, c) => s + c.articles.filter((a) => ["published", "scheduled"].includes(a.status)).length,
      0,
    ),
    totalWords,
    estimatedPages: Math.round(totalWords / WORDS_PER_PAGE),
    editedWords,
    editedPages: Math.round(editedWords / WORDS_PER_PAGE),
    materialWords,
    pendingChapters: compiledChapters.filter((c) => c.body.length === 0).length,
    editedSections,
    missingVi: bookLang === "en" ? 0 : allArticles.filter((a) => a.langUsed === "en").length,
    bookLang,
    generatedAt: new Date().toISOString(),
  }
  return { book: toBookInfo(book), front, chapters: compiledChapters, back, stats }
}
