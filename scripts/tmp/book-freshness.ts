// Số chính xác cuốn RAG (lọc theo chapter.bookId) + độ tươi năm nguồn trích dẫn
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const book = await db.book.findUnique({
    where: { slug: "ban-do-cac-he-thong-rag-hien-dai" },
    include: { chapters: true },
  })
  if (!book) return
  const chIds = book.chapters.map((c) => c.id)
  const arts = await db.article.findMany({
    where: { chapterId: { in: chIds }, lang: "en" },
    include: { sources: { include: { source: true } } },
  })
  const pub = arts.filter((a) => a.status === "published").length
  const g2 = arts.filter((a) => a.status === "pending_gate2").length
  const ap = arts.filter((a) => a.status === "approved").length
  const w = arts.reduce((s, a) => s + (a.wordCount ?? 0), 0)
  console.log(`RAG book: ${arts.length} bài EN (đăng ${pub} · chờ Cổng 2 ${g2} · approved ${ap}) · ${w.toLocaleString("vi-VN")} từ ≈ ${Math.round(w / 350)} trang sách in`)

  // năm xuất bản nguồn
  const years = new Map<number, number>()
  for (const a of arts) for (const s of a.sources) {
    const y = s.source.pubDate ? new Date(s.source.pubDate).getUTCFullYear() : 0
    if (y) years.set(y, (years.get(y) ?? 0) + 1)
  }
  const rows = [...years.entries()].sort((x, y) => y[0] - x[0])
  console.log("Năm nguồn trích dẫn (mới → cũ):")
  for (const [y, n] of rows.slice(0, 10)) console.log(`  ${y}: ${n} lượt`)
  const recent = rows.filter(([y]) => y >= 2025).reduce((s, [, n]) => s + n, 0)
  const total = rows.reduce((s, [, n]) => s + n, 0)
  console.log(`  → ${recent}/${total} lượt trích dẫn từ nguồn ≥2025 (${Math.round((recent / total) * 100)}%)`)

  // bài có ảnh bìa
  const cov = arts.filter((a) => a.coverImage).length
  console.log(`Bài có ảnh bìa: ${cov}/${arts.length}`)
}

main().finally(() => db.$disconnect())
