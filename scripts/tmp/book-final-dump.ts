// CHỐT DANH SÁCH ĐỀ TÀI SÁCH (06/12/2026 · TB chỉ thị):
// Dump đầy đủ 115 charter pending_gate1 thuộc sách (mã, chương gắn sẵn, câu hỏi)
// + trạng thái 2 charter ứng viên KEEP (IDEA-2026-11-75, IDEA-2026-11-31)
// + active book projects chưa có bài hoàn tất (thông tin).
// → dữ liệu cho quyết định KEEP (đề tài cần thiết) vs DETACH (gỡ khỏi sách).
import { db } from "../../src/lib/db"

async function main() {
  const book = await db.book.findFirst({ where: { slug: "ban-do-cac-he-thong-rag-hien-dai" } })
  if (!book) return console.log("Không tìm thấy sách")
  const chapters = await db.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } })
  const chTitle = new Map(chapters.map((c) => [c.id, `ch${c.order}`]))

  console.log("── 115+ CHARTER pending_gate1 THUỘC SÁCH (mã | ch gắn | câu hỏi) ──")
  const pending = await db.project.findMany({
    where: { bookId: book.id, status: "pending_gate1" },
    orderBy: { code: "asc" },
    select: { code: true, chapterId: true, researchQuestions: true },
  })
  console.log(`Tổng: ${pending.length}`)
  for (const p of pending) {
    const rq = ((p.researchQuestions as { q: string }[]) ?? []).map((r) => r.q).join(" ")
    const ch = p.chapterId ? (chTitle.get(p.chapterId) ?? "ch?") : "—"
    console.log(`${p.code} | ${ch} | ${rq.slice(0, 150)}`)
  }

  console.log("\n── 2 CHARTER ỨNG VIÊN KEEP ──")
  for (const code of ["IDEA-2026-11-75", "IDEA-2026-11-31"]) {
    const p = await db.project.findUnique({ where: { code }, select: { code: true, status: true, bookId: true, chapterId: true, researchQuestions: true } })
    if (!p) { console.log(`${code}: KHÔNG TÒM THẤY`); continue }
    const rq = ((p.researchQuestions as { q: string }[]) ?? []).map((r) => r.q).join(" ")
    console.log(`${p.code} [${p.status}] book=${p.bookId === book.id ? "sách" : p.bookId} ch=${p.chapterId ? chTitle.get(p.chapterId) : "—"}: ${rq.slice(0, 200)}`)
  }

  console.log("\n── ACTIVE THUỘC SÁCH CHƯA CÓ BÀI HOÀN TẤT ──")
  const active = await db.project.findMany({
    where: { bookId: book.id, status: "active" },
    select: { id: true, code: true, title: true, chapterId: true, llmUsed: true },
    orderBy: { code: "asc" },
  })
  let noArticle = 0
  for (const p of active) {
    const arts = await db.article.findMany({
      where: { projectId: p.id, lang: "en", parentArticleId: null, status: { in: ["published", "approved", "scheduled", "pending_gate2"] } },
      select: { title: true, status: true },
    })
    if (arts.length === 0) {
      noArticle++
      console.log(`${p.code} (llm ${p.llmUsed}) ch=${p.chapterId ? chTitle.get(p.chapterId) : "—"}: ${(p.title ?? "").slice(0, 120)}`)
    }
  }
  console.log(`Active thuộc sách: ${active.length} · chưa có bài hoàn tất: ${noArticle}`)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => db.$disconnect())
