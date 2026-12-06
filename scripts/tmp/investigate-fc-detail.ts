// Chi tiết ClaimCheck warn/fail từ JobStep research:fact_check của 12 bài pending
import { db } from "../../src/lib/db"

const steps = await db.jobStep.findMany({
  where: {
    name: "research:fact_check",
    startedAt: { gte: new Date("2026-12-05T08:00:00Z") },
    status: "done",
  },
  orderBy: { startedAt: "asc" },
  select: { idempotentKey: true, output: true, startedAt: true },
})
console.log(`fact_check steps từ 05/12 08:00 UTC: ${steps.length}`)
for (const s of steps) {
  const out = s.output as Record<string, unknown> | null
  if (!out) continue
  const res = (out.result ?? out) as Record<string, unknown> | null
  const checks = ((res as Record<string, unknown>)?.checks ?? []) as Record<string, unknown>[]
  const bad = checks.filter((c) => c.status !== "pass")
  if (bad.length === 0) continue
  console.log(`\n■ ${s.idempotentKey} @ ${s.startedAt?.toISOString() ?? "-"}`)
  for (const c of bad) {
    console.log(`  [${c.citationNo}] ${c.status} — ${c.note ?? ""} | cosine=${c.support} doi=${c.doi ?? "-"} alive=${c.doiAlive} nguồn="${String(c.sourceTitle).slice(0, 60)}"`)
  }
}
process.exit(0)
