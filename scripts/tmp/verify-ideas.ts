import { db } from "../../src/lib/db"
async function main() {
  const ideas = await db.idea.findMany({
    where: { origin: "tb", createdAt: { gte: new Date(Date.now() - 3600_000) } },
    orderBy: { createdAt: "asc" },
    select: { id: true, field: true, tags: true, question: true, status: true },
  })
  console.log(`Ý tưởng TB tạo trong giờ qua: ${ideas.length}`)
  for (const i of ideas) console.log(`  · [${i.field}] ${(i.tags as string[]).join(",")} — ${i.question.slice(0, 70)}…`)
  const total = await db.idea.count({ where: { status: { in: ["new", "exploring", "dismissed"] } } })
  console.log(`Tổng ý tưởng trong module: ${total}`)
}
main().catch((e) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
