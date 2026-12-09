// Đánh giá tính đầy đủ nội dung sách — truy vấn tổng quan từ DB
const { PrismaClient } = require("@prisma/client")
const p = new PrismaClient()

async function main() {
  const books = await p.book.findMany({
    include: { chapters: { orderBy: { order: "asc" }, include: { articles: true } } },
  })
  const articles = await p.article.findMany({
    where: { status: { in: ["published", "approved", "pending_gate2", "scheduled", "revision", "board_review", "draft", "citation_checked"] } },
    select: { id: true, title: true, status: true, chapterId: true, wordCount: true, updatedAt: true },
  })

  for (const b of books) {
    console.log("=== SÁCH:", b.title, "| subtitle:", (b.subtitle || "—").slice(0, 80))
    console.log("    desc:", (b.description || "—").slice(0, 260).replace(/\n/g, " "))
    let tong = 0
    for (const c of b.chapters) {
      const inCh = articles.filter((a) => a.chapterId === c.id)
      const byStatus = {}
      for (const a of inCh) byStatus[a.status] = (byStatus[a.status] || 0) + 1
      const published = inCh.filter((a) => a.status === "published").length
      const pending = inCh.filter((a) => ["pending_gate2", "approved", "scheduled", "board_review", "revision", "draft", "citation_checked"].includes(a.status)).length
      tong += published
      console.log(
        `  ch${c.order} "${c.title}" — đã đăng ${published} · đang dòng chảy ${pending} · chi tiết ${JSON.stringify(byStatus)}`
      )
    }
    console.log("  TỔNG đã đăng gán chương:", tong)
  }

  // Bài hoàn tất KHÔNG gán chương
  const noCh = articles.filter((a) => !a.chapterId && a.status === "published")
  console.log("\nBài published KHÔNG gán chương:", noCh.length)
  // Bài chờ Cổng 2 hiện tại
  const g2 = await p.gateDecision.findMany({
    where: { gate: 2, decision: "pending" },
    orderBy: { createdAt: "asc" },
  })
  const artIds = g2.map((g) => g.entityId)
  const arts = await p.article.findMany({ where: { id: { in: artIds } }, select: { title: true, status: true, chapterId: true, wordCount: true } })
  console.log("\nBài đang chờ Cổng 2:", g2.length)
  for (const a of arts) {
    const ch = a.chapterId ? (await p.chapter.findUnique({ where: { id: a.chapterId }, select: { order: true, title: true } })) : null
    console.log(`  - [${a.status}] ${a.title.slice(0, 70)} | ${a.wordCount || "?"} từ | ${ch ? "ch" + ch.order + " " + ch.title.slice(0, 30) : "CHƯA GÁN CHƯƠNG"}`)
  }

  // Tổng cả kho
  const byStatus = await p.article.groupBy({ by: ["status"], _count: true })
  console.log("\nToàn kho theo trạng thái:", JSON.stringify(byStatus.map((s) => ({ [s.status]: s._count }))))
  await p.$disconnect()
}
main()
