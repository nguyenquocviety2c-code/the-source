// Kiểm tra ngân sách LLM các project liên quan (chỉ đọc)
import { db } from "../../src/lib/db"

async function main() {
  const ids = ["b5e497f2-15e8-44ce-b2c0-4605b3ff2412"]
  const arts = await db.article.findMany({
    where: { status: "pending_gate2", lang: "en" },
    select: { projectId: true, title: true },
  })
  for (const a of arts) if (!ids.includes(a.projectId!)) ids.push(a.projectId!)
  for (const id of ids) {
    const p = await db.project.findUnique({ where: { id }, select: { code: true, title: true, llmUsed: true, llmBudget: true } })
    if (p) console.log(`${p.code} — used ${p.llmUsed}/${p.llmBudget}: ${p.title?.slice(0, 60)}`)
  }
}
main()
  .catch((e) => { console.error("LỖI:", e); process.exit(1) })
  .finally(() => db.$disconnect())
