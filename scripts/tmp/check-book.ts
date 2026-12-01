// Kiểm tra trạng thái chỉ-đọc: 8 hệ C1 + độ phủ cuốn sách (KHÔNG ghi gì)
// Chạy: (unset DATABASE_URL; bun scripts/tmp/check-book.ts)
import { db } from "../../src/lib/db"

const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CORE = [
  "IDEA-2026-11-126",
  "IDEA-2026-11-127",
  "IDEA-2026-11-128",
  "IDEA-2026-11-129",
  "IDEA-2026-11-130",
  "IDEA-2026-11-131",
  "IDEA-2026-11-132",
  "IDEA-2026-11-147",
]

async function main() {
  const book = await db.book.findUnique({
    where: { id: BOOK_ID },
    include: { chapters: { orderBy: { order: "asc" } } },
  })
  if (!book) {
    console.log("BOOK NOT FOUND")
    return
  }
  console.log(`=== SÁCH: ${book.title} (${book.slug}) — ${book.chapters.length} chương ===`)
  for (const ch of book.chapters) {
    console.log(`  [${ch.order}] ${ch.title}`)
  }

  // ── 8 hệ C1 ──
  console.log("\n=== 8 HỆ C1 TRỌNG TÂM ===")
  const coreProjects = await db.project.findMany({
    where: { bookId: BOOK_ID, code: { in: CORE } },
    include: { articles: true },
  })
  coreProjects.sort((a, b) => CORE.indexOf(a.code) - CORE.indexOf(b.code))
  for (const p of coreProjects) {
    const arts = p.articles.filter((a) => a.lang === "en")
    const a = arts[0]
    const vi = a ? (a.contentVi ? "VI✓" : "VI✗") : "-"
    const viWords = a?.contentVi ? a.contentVi.split(/\s+/).length : 0
    console.log(
      `${p.code} | ${p.status.padEnd(14)} | ${String(arts.length).padStart(2)} bài EN | ${a ? a.status : "KHÔNG CÓ BÀI"} | ${vi} (vi≈${viWords} từ) | w=${a?.wordCount ?? 0} | ${a?.title ?? ""}`
    )
  }

  // ── GateDecision gate 2 gần đây cho 8 hệ ──
  console.log("\n=== QUYẾT ĐỊNH CỔNG 2 (gate 2) MỚI NHẤT ===")
  const g2 = await db.gateDecision.findMany({
    where: { gate: 2, decidedAt: { not: null } },
    orderBy: { decidedAt: "desc" },
    take: 12,
  })
  const coreIds = new Set(coreProjects.flatMap((p) => p.articles.map((a) => a.id)))
  for (const d of g2) {
    const art = await db.article.findUnique({ where: { id: d.entityId } })
    if (!art) continue
    const tag = coreIds.has(art.id) ? "C1" : "  "
    console.log(
      `${tag} ${d.decidedAt?.toISOString()} | ${d.decision} | ${art.title.slice(0, 60)} | ${art.status}`
    )
  }

  // ── Độ phủ toàn sách: charters theo trạng thái + bài EN ──
  console.log("\n=== ĐỘ PHỦ TOÀN SÁCH ===")
  const all = await db.project.findMany({
    where: { bookId: BOOK_ID },
    include: { articles: { where: { lang: "en" } } },
  })
  console.log(`Tổng charter trong sách: ${all.length}`)
  const byStatus: Record<string, number> = {}
  for (const p of all) byStatus[p.status] = (byStatus[p.status] ?? 0) + 1
  console.log("Charter theo trạng thái:", JSON.stringify(byStatus))

  const withArticle = all.filter((p) => p.articles.length > 0)
  const published = all.filter((p) => p.articles.some((a) => a.status === "published"))
  const gate2 = all.filter((p) =>
    p.articles.some(
      (a) => a.status === "pending_gate2" || a.status === "approved" || a.status === "scheduled"
    )
  )
  console.log(
    `Có bài EN: ${withArticle.length}/${all.length} | published: ${published.length} | chờ Gate2/sau duyệt: ${gate2.length}`
  )

  // Charter CHƯA có bài — liệt kê để TB biết còn thiếu gì
  const noArticle = all.filter((p) => p.articles.length === 0)
  console.log(`\nCharter chưa có bài (${noArticle.length}):`)
  for (const p of noArticle.slice(0, 60)) {
    console.log(`  ${p.code} | ${p.status.padEnd(14)} | ${(p.title ?? "").slice(0, 70)}`)
  }

  // Bài đã publish trong sách + chương
  console.log("\n=== BÀI THEO CHƯƠNG ===")
  const arts = await db.article.findMany({
    where: { chapterId: { not: null } },
    orderBy: { createdAt: "desc" },
    include: { chapter: true },
  })
  const bookArts = arts.filter((a) => a.chapter?.bookId === BOOK_ID)
  console.log(`Bài đã gán chương trong sách: ${bookArts.length}`)
  const byChapter: Record<string, { order: number; title: string; items: string[] }> = {}
  for (const a of bookArts) {
    const key = a.chapter!.title
    if (!byChapter[key])
      byChapter[key] = { order: a.chapter!.order, title: key, items: [] }
    byChapter[key].items.push(`${a.status} · ${a.title.slice(0, 55)}${a.contentVi ? " · VI✓" : ""}`)
  }
  Object.values(byChapter)
    .sort((x, y) => x.order - y.order)
    .forEach((c) => {
      console.log(`\n[${c.order}] ${c.title} — ${c.items.length} bài`)
      for (const it of c.items) console.log(`    ${it}`)
    })
}

main()
  .catch((e) => {
    console.error("LỖI:", e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
