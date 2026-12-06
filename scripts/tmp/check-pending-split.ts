import { db } from "../../src/lib/db"
async function main() {
  const total = await db.project.count({ where: { status: "pending_gate1" } })
  const byBook = await db.project.groupBy({ by: ["bookId"], where: { status: "pending_gate1" }, _count: true })
  console.log(`Tổng pending_gate1: ${total}`)
  for (const g of byBook) console.log(`  bookId=${g.bookId ?? "(null — standalone)"}: ${g._count}`)
  // đếm pending có chapterId gắn nhưng bookId null (bất thường nếu có)
  const weird = await db.project.count({ where: { status: "pending_gate1", bookId: null, chapterId: { not: null } } })
  console.log(`Pending bookId=null nhưng còn chapterId: ${weird}`)
}
main().catch((e) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
