const { PrismaClient } = require("@prisma/client")
const p = new PrismaClient()

async function main() {
  // 1. Bản VI so với bài EN gán chương
  const book = await p.book.findFirst({ where: { title: { contains: "RAG hiện đại" } } })
  const en = await p.article.findMany({ where: { chapter: { bookId: book.id }, status: "published" }, select: { projectId: true } })
  const enProj = new Set(en.map((a) => a.projectId).filter(Boolean))
  const vi = await p.article.findMany({ where: { status: "published", lang: "vi" }, select: { projectId: true, title: true } })
  const viProj = new Set(vi.map((a) => a.projectId).filter(Boolean))
  const missingVi = [...enProj].filter((id) => !viProj.has(id))
  console.log(`Bài EN gán chương (published): ${en.length} đề tài | Bản VI published: ${vi.length} bài`)
  console.log("Đề tài sách CÓ bản VI:", enProj.size - missingVi.length, "/", enProj.size)
  if (missingVi.length) {
    const rows = await p.project.findMany({ where: { id: { in: missingVi } }, select: { title: true } })
    console.log("Đề tài THIẾU bản VI:", rows.map((r) => r.title.slice(0, 60)))
  }
  // 2. Bài Proposition approved — sao chưa đăng
  const ap = await p.article.findFirst({ where: { status: "approved" }, include: { publishSchedules: true } })
  if (ap) {
    console.log("\nBài approved:", ap.title.slice(0, 60), "| schedules:", ap.publishSchedules.length)
    for (const s of ap.publishSchedules) console.log("  schedule:", s.platform, s.status, s.scheduledAt?.toISOString?.() || s.scheduledAt)
  }
  // 3. Rejected có thuộc sách không
  const rej = await p.article.findMany({ where: { status: "rejected" }, select: { title: true, chapterId: true } })
  console.log("\nBài rejected:", rej.map((r) => r.title.slice(0, 50) + (r.chapterId ? " [SÁCH]" : " [ngoài]")))
  await p.$disconnect()
}
main()
