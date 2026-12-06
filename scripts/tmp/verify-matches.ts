// XÁC MINH tinh các match: IDEA-2026-11-31 (hallucination), -64 (ARES/ANN?),
// -9 (embedding), -40/-43/-59/-73 (multi-hop), -37/-2/-75/-39 (depth)
// + 11 ý tưởng confidence của ch5 — câu đầy đủ
import { db } from "../../src/lib/db"

async function main() {
  const codes = ["IDEA-2026-11-31", "IDEA-2026-11-64", "IDEA-2026-11-9", "IDEA-2026-11-40", "IDEA-2026-11-43", "IDEA-2026-11-59", "IDEA-2026-11-73", "IDEA-2026-11-37", "IDEA-2026-11-2", "IDEA-2026-11-75", "IDEA-2026-11-39"]
  console.log("── CHARTERS CHỜ CỔNG 1 (khớp khía cạnh) ──")
  for (const code of codes) {
    const p = await db.project.findUnique({ where: { code } })
    if (!p) continue
    const rq = ((p.researchQuestions as { q: string }[]) ?? []).map((r) => r.q).join(" | ")
    console.log(`\n${code}: ${rq}`)
  }

  console.log("\n── Ý TƯỞNG CONFIDENCE/CALIBRATION ĐANG MỞ (khớp ch5) ──")
  const ideas = await db.idea.findMany({
    where: { status: { in: ["new", "exploring"] } },
    select: { question: true, context: true, tags: true, field: true, convertedProjectId: true },
  })
  const conf = ideas.filter((i) => /calibrat|confidence|độ tự tin|hiệu chuẩn/i.test(i.question))
  for (const i of conf) {
    console.log(`\n· ${i.question}`)
    if (i.context) console.log(`  ctx: ${i.context.slice(0, 160)}`)
    const t = (i.tags as string[]) ?? []
    if (t.length) console.log(`  tags: ${t.join(", ")}`)
  }
  console.log(`\nTổng: ${conf.length}`)

  console.log("\n── Ý TƯỞNG 'survey/taxonomy/decision map' (ch0) ĐANG MỞ ──")
  const surv = ideas.filter((i) => /survey|taxonom|phân loại|tổng quan|tiến hoá|evolution|roadmap|landscape/i.test(i.question))
  for (const i of surv) console.log(`· ${i.question.slice(0, 150)}`)
  console.log(`Tổng: ${surv.length}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
