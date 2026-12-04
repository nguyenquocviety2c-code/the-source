// SHADOW ANALYSIS (K1 · 04/12/2026) — tổng hợp 242 dòng RetrievalEval kind=shadow
// thu từ 11/2026 → 03/12/2026 làm bằng chứng chốt "v2 thắng, tắt shadow luôn-bật".
// Chỉ ĐỌC DB (không đổi dữ liệu). Chạy: bun scripts/shadow-analysis.ts
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`
}

async function main() {
  const rows = await db.retrievalEval.findMany({
    where: { kind: "shadow" },
    orderBy: { createdAt: "asc" },
  })
  const v2 = rows.filter((r) => r.mode === "v2")
  const v1 = rows.filter((r) => r.mode === "v1")
  console.log(`dòng shadow: ${rows.length} (v2 ${v2.length} · v1 ${v1.length})`)

  const stat = (rs: typeof rows) => {
    if (rs.length === 0) return null
    const avgSrc = rs.reduce((s, r) => s + r.sourceCount, 0) / rs.length
    const hit = rs.filter((r) => r.firstModeHit).length / rs.length
    const casc = rs.filter((r) => r.cascaded).length / rs.length
    return { n: rs.length, avgSrc, hit, casc }
  }
  const a2 = stat(v2)!
  const a1 = stat(v1)!

  // ghép theo cặp (runId + question) có cả v1 & v2 → so số nguồn & độ phủ
  const byKey = new Map<string, { v1?: (typeof rows)[0]; v2?: (typeof rows)[0] }>()
  for (const r of rows) {
    const k = `${r.runId}|${r.question}`
    const e = byKey.get(k) ?? {}
    e[r.mode as "v1" | "v2"] = r
    byKey.set(k, e)
  }
  let pairs = 0
  let v2Superset = 0 // v2 ⊇ v1 (v1 là tập con của v2)
  let v1HasMissed = 0 // có nguồn v1 chấm điểm mà v2 không trả
  let overlap = 0 // |v1 ∩ v2| / |v1| trung bình
  for (const [, e] of byKey) {
    if (!e.v1 || !e.v2) continue
    pairs++
    const s1 = new Set((e.v1.rankedSourceIds as string[]) ?? [])
    const s2 = new Set((e.v2.rankedSourceIds as string[]) ?? [])
    let inter = 0
    for (const id of s1) if (s2.has(id)) inter++
    if (s1.size > 0) overlap += inter / s1.size
    if ([...s1].every((id) => s2.has(id))) v2Superset++
    if (s1.size > 0 && inter < s1.size) v1HasMissed++
  }

  console.log(`cặp cùng câu hỏi (v1+v2): ${pairs}`)
  console.log(`trung bình nguồn/câu: v1 ${a1.avgSrc.toFixed(1)} → v2 ${a2.avgSrc.toFixed(1)}`)
  console.log(`hit mode đầu: v1 ${pct(a1.hit)} · v2 ${pct(a2.hit)} · cascade v2 ${pct(a2.casc)}`)
  if (pairs > 0) {
    console.log(`v1 ⊆ v2 (v2 trả đủ mọi nguồn v1 trả): ${pct(v2Superset / pairs)}`)
    console.log(`v1 có nguồn v2 KHÔNG trả: ${pct(v1HasMissed / pairs)}`)
    console.log(`độ phủ v1 trong v2 (|∩|/|v1| trung bình): ${pct(overlap / pairs)}`)
  }

  // theo loại câu hỏi
  console.log("\ntheo loại câu (v2):")
  for (const t of ["mô tả", "nhân quả", "dự báo"]) {
    const rs = v2.filter((r) => (r.qType ?? "") === t)
    if (rs.length === 0) continue
    console.log(
      `  ${t}: n=${rs.length} · nguồn TQ ${ (rs.reduce((s, r) => s + r.sourceCount, 0) / rs.length).toFixed(1) } · mode đầu ${rs[0].firstMode}`,
    )
  }
  // khoảng thời gian thu
  console.log(`\nthu từ ${rows[0]?.createdAt?.toISOString()} → ${rows[rows.length - 1]?.createdAt?.toISOString()}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
