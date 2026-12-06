// ĐIỀU TRA SÁCH "Bản đồ các hệ thống RAG hiện đại" (TB yêu cầu 06/12/2026):
// các chương có cần khai thác thêm khía cạnh nào không → đề xuất bổ sung từ
// Cổng 1 (đề tài chờ duyệt) hoặc module Ý tưởng. Bản đọc:
//  · Book + chapters (title, description, order)
//  · Bài EN gốc theo từng chương (title, status, tier, wordCount)
//  · Đề tài (Project) thuộc sách: status, researchQuestions, charterNote
//  · Ý tưởng RAG đang mở (status new/exploring) + ý đã chuyển thành đề tài
import { db } from "../../src/lib/db"

async function main() {
  console.log("════ SÁCH 'Bản đồ các hệ thống RAG hiện đại' ════\n")

  const book = await db.book.findFirst({
    where: { slug: "ban-do-cac-he-thong-rag-hien-dai" },
    include: { chapters: { orderBy: { order: "asc" } } },
  })
  if (!book) {
    console.log("KHÔNG TÌM THẤY SÁCH theo slug — liệt kê tất cả Book:")
    const all = await db.book.findMany()
    console.log(all.map((b) => `${b.slug} · ${b.title}`).join("\n"))
    return
  }
  console.log(`Sách: ${book.title}${book.subtitle ? " — " + book.subtitle : ""}`)
  console.log(`Mô tả: ${book.description ?? "(trống)"}`)
  console.log(`Số chương: ${book.chapters.length}\n`)

  // Bài EN gốc theo chương
  const chapters = await db.chapter.findMany({
    where: { bookId: book.id },
    orderBy: { order: "asc" },
    include: {
      articles: {
        where: { lang: "en", parentArticleId: null },
        orderBy: [{ chapterOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  })
  for (const ch of chapters) {
    console.log(`\n[Chương ${ch.order}] ${ch.title}`)
    console.log(`  Phạm vi: ${ch.description ?? "(trống)"}`)
    console.log(`  Bài (${ch.articles.length}):`)
    for (const a of ch.articles) {
      console.log(`    · ${a.status.padEnd(14)} ${a.tier.padEnd(5)} ${String(a.wordCount ?? 0).padStart(5)}w  ${a.title}`)
    }
  }

  // Đề tài thuộc sách
  const projects = await db.project.findMany({
    where: { bookId: book.id },
    orderBy: { code: "asc" },
  })
  console.log(`\n── ĐỀ TÀI THUỘC SÁCH: ${projects.length} ──`)
  for (const p of projects) {
    const rq = (p.researchQuestions as { q: string }[]) ?? []
    console.log(`\n${p.code} [${p.status}] productType=${p.productType} llm ${p.llmUsed}/${p.llmBudget}`)
    if (p.title) console.log(`  Tiêu đề: ${p.title}`)
    console.log(`  Câu hỏi: ${rq.map((r) => r.q).join(" | ")}`)
    if (p.charterNote) console.log(`  charterNote: ${p.charterNote}`)
    const arts = await db.article.findMany({
      where: { projectId: p.id, lang: "en", parentArticleId: null },
      select: { title: true, status: true },
    })
    for (const a of arts) console.log(`    → bài: [${a.status}] ${a.title}`)
  }

  // Bài EN gốc KHÔNG thuộc chương nào nhưng project thuộc sách
  const orphan = await db.article.findMany({
    where: {
      lang: "en",
      parentArticleId: null,
      chapterId: null,
      project: { bookId: book.id },
    },
    select: { title: true, status: true, slug: true },
  })
  if (orphan.length > 0) {
    console.log(`\n── BÀI THUỘC ĐỀ TÀI SÁCH NHƯNG CHƯA VÀO CHƯƠNG: ${orphan.length} ──`)
    for (const a of orphan) console.log(`  · [${a.status}] ${a.title}`)
  }

  // Ý tưởng RAG mở
  const ideas = await db.idea.findMany({
    where: {
      status: { in: ["new", "exploring"] },
      OR: [
        { tags: { not: null } },
      ],
    },
    orderBy: { createdAt: "asc" },
  })
  const ragIdeas = ideas.filter((i) => {
    const t = ((i.tags as string[]) ?? []).join(" ").toLowerCase()
    const q = i.question.toLowerCase()
    return t.includes("rag") || q.includes("rag") || q.includes("retriev") || q.includes("chunk") || q.includes("rerank") || q.includes("embedding") || q.includes("vector") || q.includes("context") || q.includes("llm") || q.includes("agent")
  })
  console.log(`\n── Ý TƯỞNG RAG/L relacionados ĐANG MỞ: ${ragIdeas.length}/${ideas.length} (lọc theo tags + từ khoá) ──`)
  for (const i of ragIdeas) {
    console.log(`\n[${i.status}/${i.field}] ${i.question}`)
    if (i.context) console.log(`  Bối cảnh: ${i.context.slice(0, 220)}`)
    const t = (i.tags as string[]) ?? []
    if (t.length > 0) console.log(`  tags: ${t.join(", ")}`)
  }

  // Ý tưởng ĐÃ chuyển thành đề tài thuộc sách (convertedProjectId → project bookId)
  const converted = await db.idea.findMany({
    where: { convertedProject: { bookId: book.id } },
    orderBy: { createdAt: "asc" },
  })
  console.log(`\n── Ý TƯỞNG ĐÃ CHUYỂN THÀNH ĐỀ TÀI THUỘC SÁCH: ${converted.length} ──`)
  for (const i of converted) console.log(`  · ${i.question.slice(0, 120)}`)

  // Đề tài chờ Cổng 1 KHÔNG thuộc sách (so sánh — có ý RAG nào đáng đưa vào sách?)
  const gate1 = await db.project.findMany({
    where: { status: "pending_gate1" },
    orderBy: { createdAt: "asc" },
  })
  console.log(`\n── ĐỀ TÀI CHỜ CỔNG 1 (toàn hệ thống): ${gate1.length} ──`)
  for (const p of gate1) {
    const rq = (p.researchQuestions as { q: string }[]) ?? []
    console.log(`  ${p.code} ${p.title ?? ""} — ${rq.map((r) => r.q).join(" | ")}`)
  }

  console.log("\n════ HẾT ════")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
