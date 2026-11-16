// GOLDEN SET EVAL (RB 8.3) — baseline P0/P1 trên golden set, TIER 0–1 thuần.
//
// Chạy v1 (đường cũ) vs v2 (router mềm + RRF + láng giềng + kgpath) cho TỪNG
// câu hỏi golden, đối chiếu qrels → bảng chỉ số:
//   1. relevance@6  — CHÍNH: tỷ lệ nguồn top-6 đạt grade ≥ 1 (liên quan một phần trở lên)
//   2. hit-rate mode đầu + tỷ lệ cascade (chẩn đoán — cascade là thiết kế, RB 8.3)
//   3. chi phí LLM/câu — 0 (thuần; rerank/CRAG không chạy ở đây — đo riêng trong shadow)
// Kết quả ghi: bảng RetrievalEval (kind=golden) + báo cáo MD docs/golden/baseline-*.md
// NGƯỠNG chấp nhận P1/P2 chốt SAU khi có baseline này (RB 10).
//
// Chạy: unset DATABASE_URL && bun scripts/golden-set-eval.ts
import { PrismaClient } from "@prisma/client"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { retrieveForQuestions, shadowV1ForQuestions } from "../src/lib/retrieval"

const db = new PrismaClient()
const DIR = join(process.cwd(), "docs", "golden")

type GoldenQ = { id: string; domain: string; q: string; type: string; origin: string }
type Qrels = { judgeVersion: string; grades: Record<string, Record<string, number>> }

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`
}

async function main() {
  const golden = JSON.parse(readFileSync(join(DIR, "golden-set.json"), "utf-8")) as { questions: GoldenQ[]; snapshot: { sourceCount: number } }
  const qrels = existsSync(join(DIR, "qrels.json"))
    ? (JSON.parse(readFileSync(join(DIR, "qrels.json"), "utf-8")) as Qrels)
    : null
  if (!qrels) throw new Error("Chưa có qrels.json — chạy golden-set-qrels.ts trước")

  const graded = golden.questions.filter((q) => qrels.grades[q.id] && Object.keys(qrels.grades[q.id]).length > 0)
  if (graded.length < golden.questions.length) {
    console.warn(`⚠ qrels thiếu ${golden.questions.length - graded.length}/${golden.questions.length} câu — chỉ đánh giá trên ${graded.length} câu đã chấm`)
  }
  console.log(`── golden eval · ${graded.length} câu · judge ${qrels.judgeVersion} · snapshot ${golden.snapshot.sourceCount} nguồn`)

  const grade = (qid: string, sid: string) => qrels.grades[qid]?.[sid] ?? 0 // thiếu = chưa từng thấy → tính 0

  type Row = {
    qid: string
    domain: string
    type: string
    mode: "v1" | "v2"
    firstMode: string | null
    firstModeHit: boolean | null
    cascaded: boolean
    ranked: string[]
    rel6: number // |top6 ∩ grade≥1| / 6
    hit2in6: boolean // có nguồn grade 2 trong top-6 (chẩn đoán)
    returned: number
  }
  const rows: Row[] = []

  for (const [i, gq] of graded.entries()) {
    const v2 = (await retrieveForQuestions([{ q: gq.q, type: gq.type }], { domain: gq.domain })).perQuestion[0]
    const v1 = (await shadowV1ForQuestions([{ q: gq.q, type: gq.type }]))[0]
    for (const [mode, ranked, fm, hit, casc] of [
      ["v2", v2.rankedSourceIds, v2.firstMode, v2.firstModeHit, v2.cascaded],
      ["v1", v1.rankedSourceIds, "local", v1.rankedSourceIds.length >= 3, v1.rankedSourceIds.length < 3],
    ] as const) {
      const top6 = ranked.slice(0, 6)
      rows.push({
        qid: gq.id,
        domain: gq.domain,
        type: gq.type,
        mode,
        firstMode: fm,
        firstModeHit: hit,
        cascaded: casc,
        ranked,
        rel6: top6.filter((sid) => grade(gq.id, sid) >= 1).length / 6,
        hit2in6: top6.some((sid) => grade(gq.id, sid) >= 2),
        returned: ranked.length,
      })
    }
    if ((i + 1) % 20 === 0) console.log(`  … ${i + 1}/${graded.length} câu`)
  }

  // ── tổng hợp theo mode
  function agg(mode: "v1" | "v2", filter?: (r: Row) => boolean) {
    const rs = rows.filter((r) => r.mode === mode && (!filter || filter(r)))
    if (rs.length === 0) return null
    return {
      n: rs.length,
      rel6: rs.reduce((s, r) => s + r.rel6, 0) / rs.length,
      firstHit: rs.filter((r) => r.firstModeHit).length / rs.length,
      cascaded: rs.filter((r) => r.cascaded).length / rs.length,
      hit2in6: rs.filter((r) => r.hit2in6).length / rs.length,
      returned: rs.reduce((s, r) => s + r.returned, 0) / rs.length,
    }
  }

  const runId = `golden-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16)}`
  // ghi RetrievalEval (kind=golden) — 2 dòng/câu
  await db.retrievalEval.createMany({
    data: rows.map((r) => ({
      runId,
      kind: "golden",
      mode: r.mode,
      question: `${r.qid}`,
      qType: r.type,
      firstMode: r.firstMode,
      firstModeHit: r.firstModeHit,
      cascaded: r.cascaded,
      rankedSourceIds: r.ranked.slice(0, 12),
      scores: [] as number[],
      sourceCount: r.returned,
    })),
  })

  // ── báo cáo MD
  const dateKey = new Date().toISOString().slice(0, 10)
  const md: string[] = []
  md.push(`# Baseline golden set — ${dateKey} (runId \`${runId}\`)`, "")
  md.push(`- Câu hỏi: ${graded.length}/${golden.questions.length} đã có qrels (judge \`${qrels.judgeVersion}\`)`)
  md.push(`- Snapshot kho lúc soạn: ${golden.snapshot.sourceCount} nguồn · đo TIER 0–1 thuần (0 LLM call)`)
  md.push(`- Chỉ số CHÍNH: **relevance@6** = tỷ lệ nguồn top-6 đạt grade ≥ 1 theo qrels (RB 8.3)`)
  md.push("")
  md.push("## Tổng thể (v1 vs v2)", "")
  md.push("| Chỉ số | v1 (cũ) | v2 (P0+P1) |")
  md.push("|---|---|---|")
  const a1 = agg("v1")!
  const a2 = agg("v2")!
  md.push(`| relevance@6 (CHÍNH) | ${pct(a1.rel6)} | **${pct(a2.rel6)}** |`)
  md.push(`| hit-rate mode đầu tiên | ${pct(a1.firstHit)} | ${pct(a2.firstHit)} |`)
  md.push(`| tỷ lệ cascade (chẩn đoán) | ${pct(a1.cascaded)} | ${pct(a2.cascaded)} |`)
  md.push(`| có nguồn grade-2 trong top-6 | ${pct(a1.hit2in6)} | ${pct(a2.hit2in6)} |`)
  md.push(`| số nguồn trung bình trả về | ${a1.returned.toFixed(1)} | ${a2.returned.toFixed(1)} |`)
  md.push(`| chi phí LLM/câu | 0 | 0 (TIER 0–1 thuần) |`)
  md.push("")

  md.push("## Theo domain (relevance@6)", "")
  md.push("| Domain | v1 | v2 | Δ |")
  md.push("|---|---|---|---|")
  for (const d of ["formal", "life", "social", "applied"]) {
    const x = agg("v1", (r) => r.domain === d)
    const y = agg("v2", (r) => r.domain === d)
    if (x && y) md.push(`| ${d} | ${pct(x.rel6)} | ${pct(y.rel6)} | ${y.rel6 - x.rel6 >= 0 ? "+" : ""}${((y.rel6 - x.rel6) * 100).toFixed(1)}pp |`)
  }
  md.push("")
  md.push("## Theo loại câu hỏi (relevance@6)", "")
  md.push("| Loại | n | v1 | v2 | Δ |")
  md.push("|---|---|---|---|---|")
  for (const t of ["mô tả", "nhân quả", "dự báo"]) {
    const x = agg("v1", (r) => r.type === t)
    const y = agg("v2", (r) => r.type === t)
    if (x && y) md.push(`| ${t} | ${y.n} | ${pct(x.rel6)} | ${pct(y.rel6)} | ${y.rel6 - x.rel6 >= 0 ? "+" : ""}${((y.rel6 - x.rel6) * 100).toFixed(1)}pp |`)
  }
  md.push("")
  md.push("## Ghi chú / việc kế tiếp", "")
  md.push("- Ngưỡng chấp nhận P1/P2 chốt SAU baseline này (RB 10) — không đặt trước.")
  md.push("- TB spot-check 10% qua `spot-check.md` trước khi tin số liệu (RB 8.2).")
  md.push("- rerank + CRAG-lite (TIER 3) không đo ở đây — theo dõi qua shadow mode trong pipeline thật (RetrievalEval kind=shadow).")
  md.push("- Câu `dự báo` còn rất ít (2/80) — bổ sung sau khi P2 digest 2 tầng chạy.")

  const outFile = join(DIR, `baseline-${dateKey}.md`)
  writeFileSync(outFile, md.join("\n"))

  // in nhanh console
  console.log(`\n═══ BASELINE ${runId} ═══`)
  console.log(`relevance@6      v1 ${pct(a1.rel6)}  →  v2 ${pct(a2.rel6)}`)
  console.log(`hit mode đầu     v1 ${pct(a1.firstHit)}  →  v2 ${pct(a2.firstHit)} · cascade v2 ${pct(a2.cascaded)}`)
  console.log(`grade-2 trong 6  v1 ${pct(a1.hit2in6)}  →  v2 ${pct(a2.hit2in6)}`)
  console.log(`trung bình nguồn v1 ${a1.returned.toFixed(1)}  →  v2 ${a2.returned.toFixed(1)}`)
  console.log(`\n→ ${outFile}`)
  console.log(`→ RetrievalEval: ${rows.length} dòng (kind=golden)`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
