// Kiểm tra illustrator runs gần đây + bài pending_gate2 thiếu ảnh
import { db } from "../../src/lib/db"
import { IMAGE_LINE_RE } from "../../src/lib/agents/illustrator"

async function main() {
  console.log("== AgentRun illustrator (10 gần nhất) ==")
  const runs = await db.agentRun.findMany({
    where: { agentRole: "illustrator" },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { createdAt: true, action: true, resultSummary: true, lessons: true },
  })
  for (const r of runs) {
    console.log(`- [${r.createdAt.toISOString()}] ${r.action}: ${r.resultSummary}`)
    const les = (r.lessons as string[] | null) ?? []
    for (const l of les) console.log(`    · ${l}`)
  }

  console.log("\n== Bài pending_gate2 (EN) — có/không ảnh ==")
  const arts = await db.article.findMany({
    where: { status: "pending_gate2", lang: "en" },
    select: { id: true, slug: true, tier: true, title: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  })
  for (const a of arts) {
    const full = await db.article.findUnique({ where: { id: a.id }, select: { contentMd: true } })
    const has = full?.contentMd ? IMAGE_LINE_RE.test(full.contentMd) : false
    console.log(`${has ? "[img]" : "[NO ]"} ${a.slug} (${a.tier}, ${a.updatedAt.toISOString()})`)
  }
}

main()
  .catch((e) => { console.error("LỖI:", e); process.exit(1) })
  .finally(() => db.$disconnect())
