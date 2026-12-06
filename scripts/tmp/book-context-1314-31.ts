// Bài đã có trong chương 3 & 5 của sách + tổng quan 12 đề tài chốt
import { db } from "../../src/lib/db"

const ALL12 = [
  "IDEA-2026-12-17", "IDEA-2026-12-8", "IDEA-2026-12-9",
  "IDEA-2026-12-10", "IDEA-2026-12-11", "IDEA-2026-12-12",
  "IDEA-2026-12-13", "IDEA-2026-12-14", "IDEA-2026-11-31",
  "IDEA-2026-11-75", "IDEA-2026-12-15", "IDEA-2026-12-16",
]

async function main() {
  const book = await db.book.findFirst({ where: { title: { contains: "Bản đồ các hệ thống RAG" } }, select: { id: true, title: true } })
  if (!book) {
    console.log("Không tìm thấy sách!")
    return
  }
  console.log(`SÁCH: ${book.title}`)
  for (const ch of await db.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" }, select: { order: true, title: true, id: true } })) {
    if (ch.order !== 3 && ch.order !== 5) continue
    console.log(`\n== CHƯƠNG ${ch.order} — ${ch.title}`)
    const arts = await db.article.findMany({
      where: { chapterId: ch.id, parentArticleId: null },
      orderBy: { createdAt: "asc" },
      select: { title: true, status: true, wordCount: true, lang: true },
    })
    for (const a of arts) console.log(`  · ${a.title.slice(0, 85)} [${a.status}]`)
  }
  console.log("\n== 12 ĐỀ TÀI CHỐT — trạng thái hiện tại")
  for (const code of ALL12) {
    const p = await db.project.findUnique({ where: { code }, select: { status: true, title: true, chapterId: true } })
    if (!p) {
      console.log(`  ${code} → KHÔNG TỒN TẠI`)
      continue
    }
    const ch = p.chapterId ? await db.chapter.findUnique({ where: { id: p.chapterId }, select: { order: true } }) : null
    const arts = await db.article.findMany({ where: { projectId: p.id, parentArticleId: null }, select: { status: true, wordCount: true } })
    const st = arts.length ? arts.map(a => a.status).join(",") : "—"
    console.log(`  ${code} [ch${ch?.order ?? "?"}] ${p.status} · bài: ${st} · ${p.title.slice(0, 60)}`)
  }
}

main().finally(() => db.$disconnect())
