// GOLDEN EVAL TẰNG DỰNG (K2 · 04/12 — đánh giá kiến trúc) — chuyển từ script chạy
// tay (scripts/golden-set-eval.ts) thành hàm dùng chung để:
//   1. pha CONSOLIDATE chạy ĐỊNH KỲ hàng tuần (step idempotent theo tuần ISO —
//      xem phases.ts `consolidate:golden_eval`) — cơ chế đánh giá retrieval có nhịp
//      thay vì chỉ chạy khi nhớ ra;
//   2. driver scripts/golden-run-now.ts chạy tay khi cần.
// Đo TIER 0–1 thuần (0 call LLM — embed rẻ không tính budget). Chỉ số chính
// relevance@6 = tỷ lệ nguồn top-6 đạt grade ≥ 1 theo qrels (RB 8.3).
// Ghi: bảng RetrievalEval (kind=golden) + best-effort báo cáo MD docs/golden/.
import { db } from "../db"
import { retrieveForQuestions, shadowV1ForQuestions } from "../retrieval"
import { GOLDEN_QUESTIONS, GOLDEN_JUDGE, GOLDEN_SNAPSHOT_SOURCES, type GoldenQuestion } from "./golden-data"
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

// Tuần ISO (vd 2026-W49) — khoá idempotent cho step chạy hàng tuần trong CONSOLIDATE
export function isoYearWeek(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`
}

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`

type ModeStat = { rel6: number; firstHit: number; hit2in6: number; returned: number }

type Row = {
  q: GoldenQuestion
  mode: "v1" | "v2"
  firstMode: string | null
  firstModeHit: boolean | null
  cascaded: boolean
  ranked: string[]
  rel6: number
  hit2in6: boolean
  returned: number
}

export type GoldenEvalSummary = {
  runId: string
  graded: number
  total: number
  judge: string
  snapshotSources: number
  durationMs: number
  v1: { rel6: number; firstHit: number; hit2in6: number; returned: number }
  v2: { rel6: number; firstHit: number; hit2in6: number; returned: number }
  rowsNew: number
  reportPath: string | null
}

export async function runGoldenEval(): Promise<GoldenEvalSummary> {
  const started = Date.now()
  const graded = GOLDEN_QUESTIONS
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
        q: gq,
        mode,
        firstMode: fm,
        firstModeHit: hit,
        cascaded: casc,
        ranked,
        rel6: top6.filter((sid) => (gq.grades[sid] ?? 0) >= 1).length / 6,
        hit2in6: top6.some((sid) => (gq.grades[sid] ?? 0) >= 2),
        returned: ranked.length,
      })
    }
    if ((i + 1) % 20 === 0) console.log(`[golden] … ${i + 1}/${graded.length} câu`)
  }

  const agg = (mode: "v1" | "v2") => {
    const rs = rows.filter((r) => r.mode === mode)
    return {
      rel6: rs.reduce((s, r) => s + r.rel6, 0) / rs.length,
      firstHit: rs.filter((r) => r.firstModeHit).length / rs.length,
      hit2in6: rs.filter((r) => r.hit2in6).length / rs.length,
      returned: rs.reduce((s, r) => s + r.returned, 0) / rs.length,
    }
  }
  const a1 = agg("v1")
  const a2 = agg("v2")

  const runId = `golden-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16)}`
  await db.retrievalEval.createMany({
    data: rows.map((r) => ({
      runId,
      kind: "golden",
      mode: r.mode,
      question: r.q.id,
      qType: r.q.type,
      firstMode: r.firstMode,
      firstModeHit: r.firstModeHit,
      cascaded: r.cascaded,
      rankedSourceIds: r.ranked.slice(0, 12),
      scores: [] as number[],
      sourceCount: r.returned,
    })),
  })

  const dateKey = new Date().toISOString().slice(0, 10)
  const reportPath = writeGoldenReport(dateKey, runId, a1, a2, graded.length)

  return {
    runId,
    graded: graded.length,
    total: graded.length,
    judge: GOLDEN_JUDGE,
    snapshotSources: GOLDEN_SNAPSHOT_SOURCES,
    durationMs: Date.now() - started,
    v1: a1,
    v2: a2,
    rowsNew: rows.length,
    reportPath,
  }
}

// Báo cáo MD best-effort — luôn nhắm docs/golden của REPO GỐC (PM2 standalone
// chdir vào .next/standalone — xem FIX bên dưới; driver chạy tay cwd = repo gốc).
// Ghi không được thì để null — số liệu vẫn sống trong RetrievalEval + JobStep output.
function writeGoldenReport(dateKey: string, runId: string, a1: ModeStat, a2: ModeStat, nGraded: number): string | null {
  const md: string[] = []
  md.push(`# Baseline golden set — ${dateKey} (runId \`${runId}\`)`)
  md.push("")
  md.push(`- Câu hỏi: ${nGraded} đã có qrels (judge \`${GOLDEN_JUDGE}\`) · kho đã lớn hơn snapshot soạn (${GOLDEN_SNAPSHOT_SOURCES} nguồn)`)
  md.push("- Tự động sinh bởi pha CONSOLIDATE (K2 · 04/12) — chạy hàng tuần, TIER 0–1 thuần (0 LLM call)")
  md.push("")
  md.push("## Tổng thể (v1 vs v2)")
  md.push("")
  md.push("| Chỉ số | v1 (cũ) | v2 (P0+P1) |")
  md.push("|---|---|---|")
  md.push(`| relevance@6 (CHÍNH) | ${pct(a1.rel6)} | **${pct(a2.rel6)}** |`)
  md.push(`| hit-rate mode đầu tiên | ${pct(a1.firstHit)} | ${pct(a2.firstHit)} |`)
  md.push(`| có nguồn grade-2 trong top-6 | ${pct(a1.hit2in6)} | ${pct(a2.hit2in6)} |`)
  md.push(`| số nguồn trung bình trả về | ${a1.returned.toFixed(1)} | ${a2.returned.toFixed(1)} |`)
  md.push("")

  // FIX 04/12 (rà soát sau triển khai): PM2 chạy standalone — server.js gọi
  // process.chdir(__dirname) → cwd = .next/standalone → nếu cứ ghi theo cwd thì
  // candidate đầu tiên là .next/standalone/docs/golden (mkdir vẫn thành công!) —
  // báo cáo rơi vào trong .next, bị XOÁ khi build lại. Nhận diện cwd standalone
  // thì leo về repo gốc; candidate cũ giữ lại làm fallback (driver chạy tay từ
  // repo gốc → candidate đầu trùng candidate cuối, hành xử như cũ).
  const cwd = process.cwd()
  const repoRoot = /[\\/]\.next[\\/]standalone$/.test(cwd) ? path.resolve(cwd, "..", "..") : cwd
  const candidates = [path.join(repoRoot, "docs", "golden"), path.join(cwd, "docs", "golden")]
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true })
      const out = path.join(dir, `baseline-${dateKey}.md`)
      writeFileSync(out, md.join("\n"), "utf-8")
      try {
        appendFileSync(path.join(dir, "baseline-history.log"), `${dateKey} · ${runId} · rel@6 v1 ${pct(a1.rel6)} → v2 ${pct(a2.rel6)}\n`, "utf-8")
      } catch {
        /* lịch sử ghi không được — không sao */
      }
      return out
    } catch {
      /* thử thư mục kế */
    }
  }
  return null
}
