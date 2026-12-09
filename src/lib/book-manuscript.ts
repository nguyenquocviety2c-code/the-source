// THE SOURCE — BẢN THẢO BIÊN TẬP SÁCH (09/12/2026 · TB chỉ thị "nút Biên tập")
// Một cuốn sách gồm NHIỀU bài → nội dung rất dài, KHÔNG thể biên tập/toàn bộ
// một lần. Bản thảo dựng TỪNG PHẦN theo đúng trình tự TB yêu cầu: Lời nói đầu →
// từng chương (đoạn mở chương + các bài đã biên tập) → Lời kết · Tham khảo ·
// Phụ lục. Phần CHƯA được viết để trống (không sinh nội dung tự động).
//
// NGUỒN NỘI DUNG: bài trong chương dùng bản VI (contentVi) nếu có, fallback
// bản EN (contentMd) — như trình đọc blog. Khi TB/agent biên tập một mục, bản
// đã sửa lưu vào bảng BookSection (bản đè) — KHÔNG ghi đè Article.contentVi/
// contentMd: bài đăng blog giữ nguyên, bản in sách tách rời khỏi bản blog.
//
// Các hàm chính:
//   manuscriptOutline(bookId)            — cấu trúc mục lục + thống kê (nhẹ, không tải nội dung)
//   manuscriptSectionContent(bookId, key) — nội dung một mục (dùng khi TB mở mục)
//   saveManuscriptSection(bookId, key, md) — lưu bản biên tập của mục
//   deleteManuscriptSection(bookId, key)   — bỏ bản đè → phục hồi nội dung gốc
//   compileManuscriptFull(bookId)          — biên dịch trọn cuốn (cho xuất file)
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
// preface | conclusion | references | appendix | lead:<chapterId> | article:<articleId>
const KEY_RE = /^(preface|conclusion|references|appendix|lead:[0-9a-f-]{36}|article:[0-9a-f-]{36})$/

export const CUSTOM_LABELS: Record<string, string> = {
  preface: "Lời nói đầu",
  conclusion: "Lời kết",
  references: "Tham khảo",
  appendix: "Phụ lục",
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
  | { kind: "article"; key: string; article: { id: string; chapterId: string | null } }

async function resolveSectionKey(bookId: string, key: string): Promise<KeyInfo | null> {
  if (!isValidSectionKey(key)) return null
  if (key in CUSTOM_LABELS) return { kind: "custom", key, label: CUSTOM_LABELS[key] }
  const [tag, id] = key.split(":")
  if (tag === "lead") {
    const chapter = await db.chapter.findFirst({ where: { id, bookId }, select: { id: true, title: true, order: true } })
    return chapter ? { kind: "lead", key, chapter } : null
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

// ── CẤU TRÚC BẢN THẢO (mục lục + thống kê) ─────────────────────────────────
export async function manuscriptOutline(bookId: string): Promise<ManuscriptResponse | null> {
  const book = await loadBookWithSections(bookId)
  if (!book) return null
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
      label: CUSTOM_LABELS[key],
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
    // đoạn mở chương — mục biên tập riêng của TB/agent (ban đầu để trống)
    const leadKey = `lead:${ch.id}`
    const leadRow = overrides.get(leadKey)
    const leadContent = leadRow?.contentMd ?? ""
    const leadNonEmpty = leadContent.trim().length > 0
    sections.push({
      key: leadKey,
      kind: "chapter-lead",
      label: `Đoạn mở chương ${ci + 1}`,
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
        label: vi ? (a.titleVi ?? a.title) : a.title,
        chapterIndex: ci,
        chapterTitle: ch.title,
        articleIndex: ai,
        wordCount: edited ? countWords(row!.contentMd) : (a.wordCount ?? 0),
        status: edited ? "edited" : "original",
        langUsed: edited ? null : vi ? "vi" : "en",
        hasVi: vi,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      })
    }
  }
  pushCustom("conclusion")
  pushCustom("references")
  pushCustom("appendix")

  const articleSections = sections.filter((s) => s.kind === "article")
  const totalWords = sections.reduce((s, x) => s + x.wordCount, 0)
  const stats: ManuscriptStats = {
    chapterCount: chapters.length,
    articleCount: articleSections.length,
    publishedCount: chapters.reduce(
      (s, c) => s + c.articles.filter((a) => ["published", "scheduled"].includes(a.status)).length,
      0,
    ),
    totalWords,
    estimatedPages: Math.round(totalWords / WORDS_PER_PAGE),
    editedSections: sections.filter((s) => s.status === "edited").length,
    missingVi: articleSections.filter((s) => s.hasVi === false).length,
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

  if (info.kind === "custom" || info.kind === "lead") {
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
      chapter: info.kind === "lead" ? info.chapter : null,
      article: null,
    }
  }

  // mục bài viết: bản đè (nếu có) hoặc nội dung gốc VI/EN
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
  } else if (a.contentVi) {
    content = cleanForManuscript(a.contentVi)
    status = "original"
    langUsed = "vi"
  } else {
    content = cleanForManuscript(a.contentMd)
    status = "original"
    langUsed = "en"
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
      displayTitle: hasVi ? (a.titleVi ?? a.title) : a.title,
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
  lead: string // đã clean (rỗng nếu chưa viết)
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
  const chapters = await loadChaptersFull(bookId)
  const overrides = new Map(book.sections.map((s) => [s.key, s]))

  const customOf = (key: string): CompiledCustom | null => {
    const content = cleanForManuscript(overrides.get(key)?.contentMd)
    return content ? { key, title: CUSTOM_LABELS[key], contentMd: content } : null
  }

  let totalWords = 0
  const compiledChapters: CompiledChapter[] = chapters.map((ch, ci) => {
    const lead = cleanForManuscript(overrides.get(`lead:${ch.id}`)?.contentMd)
    const articles: CompiledArticle[] = ch.articles.map((a) => {
      const row = overrides.get(`article:${a.id}`)
      const edited = !!(row && row.contentMd.trim().length > 0)
      const langUsed: "vi" | "en" = a.contentVi ? "vi" : "en"
      const contentMd = cleanForManuscript(edited ? row!.contentMd : (a.contentVi ?? a.contentMd))
      const wordCount = countWords(contentMd)
      totalWords += wordCount
      return {
        id: a.id,
        slug: a.slug,
        displayTitle: langUsed === "vi" ? (a.titleVi ?? a.title) : a.title,
        status: a.status,
        tier: a.tier,
        langUsed,
        wordCount,
        contentMd,
        sources: mapSources(a.sources),
      }
    })
    totalWords += countWords(lead)
    return { id: ch.id, title: ch.title, number: ci + 1, lead, articles }
  })

  const front = customOf("preface")
  const back = [customOf("conclusion"), customOf("references"), customOf("appendix")].filter(
    (x): x is CompiledCustom => x !== null,
  )
  for (const c of [front, ...back]) if (c) totalWords += countWords(c.contentMd)

  const allArticles = compiledChapters.flatMap((c) => c.articles)
  const stats: ManuscriptStats = {
    chapterCount: compiledChapters.length,
    articleCount: allArticles.length,
    publishedCount: allArticles.filter((a) => ["published", "scheduled"].includes(a.status)).length,
    totalWords,
    estimatedPages: Math.round(totalWords / WORDS_PER_PAGE),
    editedSections: compiledChapters.filter((c) => c.lead.length > 0).length + overrides.size,
    missingVi: allArticles.filter((a) => a.langUsed === "en").length,
    generatedAt: new Date().toISOString(),
  }
  return { book: toBookInfo(book), front, chapters: compiledChapters, back, stats }
}
