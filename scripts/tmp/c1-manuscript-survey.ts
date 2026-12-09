// Khảo sát: sách RAG EN + chương 1 "The RAG Evolution Map" + 5 bài của chương
import { db } from "../../src/lib/db"

async function main() {
  const books = await db.book.findMany({ select: { id: true, slug: true, title: true, subtitle: true, lang: true, author: true, coverImage: true } })
  console.log("== BOOKS ==")
  console.log(JSON.stringify(books, null, 1))

  const rag = books.find((b) => b.slug.includes("rag")) ?? books[0]
  const chapters = await db.chapter.findMany({
    where: { bookId: rag.id },
    orderBy: { order: "asc" },
    select: { id: true, title: true, order: true, description: true },
  })
  console.log("\n== CHAPTERS ==")
  console.log(JSON.stringify(chapters, null, 1))

  const ch1 = chapters.find((c) => c.title.toLowerCase().includes("evolution")) ?? chapters[0]
  console.log("\n== CH1 PICKED ==", ch1.title)

  const articles = await db.article.findMany({
    where: { chapterId: ch1.id, parentArticleId: null, status: { not: "rejected" } },
    orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, slug: true, title: true, status: true, tier: true, wordCount: true,
      chapterOrder: true, createdAt: true, publishedAt: true,
    },
  })
  console.log("\n== CH1 ARTICLES ==")
  for (const a of articles) {
    console.log(`${String(a.chapterOrder ?? "?").padStart(2)} | ${a.title} | ${a.status} | ${a.wordCount} từ | ${a.id}`)
  }

  const sections = await db.bookSection.findMany({
    where: { bookId: rag.id },
    select: { key: true, contentMd: true },
  })
  console.log("\n== BOOK SECTIONS ==")
  for (const s of sections) {
    console.log(`${s.key}: ${s.contentMd.trim().length} chars, ${s.contentMd.trim().match(/\S+/g)?.length ?? 0} words`)
  }

  const allArts = await db.article.count({ where: { chapter: { bookId: rag.id }, parentArticleId: null } })
  console.log("\nTotal articles in book:", allArts)
}

main().catch((e: unknown) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
