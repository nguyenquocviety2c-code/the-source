// RG-4 (06/12 — sau khi sửa model NIM rerank theo chỉ dẫn TB) — RERANK A/B OFFLINE
// trên golden set, theo đúng pattern golden-hyde-eval.ts:
//   A = hiện trạng: thứ tự RRF tầng TIER 0–1 (retrieveForQuestions, 0 call LLM)
//   B = NIM nemotron-3.5-rerank-8b (model hosted HIỆN TẠI, docs chính thức)
//   C = NIM nemotron-3.5-rerank-1b (biến thể nhẹ ~0.4s/call, KHÔNG có docs chính thức)
// Cùng pool top-20 sau RRF cho cả 3 (đúng như rerankCandidates trong researcher.ts
// chỉ ĐỔI THỨ TỰ, không đổi tập ứng viên) → so rel@6 / hit2in6 / NDCG@6 trên qrels
// golden (50 câu VI, qrels rubric-3muc-v1) — rủi ro #1 của kế hoạch RG-4 là
// cross-lingual VI→EN, đo thẳng trên câu VI hỏi kho EN.
// Điểm checkpoints docs/golden/rerank-ab-raw.json (idempotent — chạy lại nối tiếp
// câu còn thiếu, không tính lại câu đã có). 0 call GLM — không đếm budget charter.
// Chạy: bun scripts/golden-rerank-ab.ts (bun tự nạp .env)
import { PrismaClient } from "@prisma/client"
import { readFileSync, existsSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { retrieveForQuestions } from "../src/lib/retrieval"
import { nimRerank } from "../src/lib/nim-rerank"
import { GOLDEN_QUESTIONS } from "../src/lib/eval/golden-data"

const db = new PrismaClient()
const DIR = join(process.cwd(), "docs", "golden")
const RAW = join(DIR, "rerank-ab-raw.json")

const MODEL_B = "nvidia/nemotron-3.5-rerank-8b"
const MODEL_C = "nvidia/nemotron-3.5-rerank-1b"

type Row = {
  qid: string
  pool: string[] // thứ tự RRF (variant A) sau khi cắt top-20
  orderB: string[] // lỗi call → lặp A (báo riêng số lỗi)
  orderC: string[]
  latB: number // ms
  latC: number
  errB?: string
  errC?: string
}

const ndcg6 = (order: string[], grades: Record<string, number>): number => {
  let dcg = 0
  order.slice(0, 6).forEach((sid, i) => {
    dcg += (grades[sid] ?? 0) / Math.log2(i + 2)
  })
  let idcg = 0
  Object.values(grades)
    .sort((a, b) => b - a)
    .slice(0, 6)
    .forEach((g, i) => {
      idcg += g / Math.log2(i + 2)
    })
  return idcg > 0 ? dcg / idcg : 0
}

async function rerankOrder(q: string, passages: string[], model: string): Promise<{ order: number[] | null; ms: number; err?: string }> {
  const t0 = Date.now()
  try {
    const res = await nimRerank(q, passages, { model })
    return { order: res.map((r) => r.index), ms: Date.now() - t0 }
  } catch (e) {
    return { order: null, ms: Date.now() - t0, err: String((e as Error).message).slice(0, 100) }
  }
}

async function main() {
  const graded = GOLDEN_QUESTIONS.filter((q) => Object.keys(q.grades).length > 0)
  console.log(`── Rerank A/B · ${graded.length} câu golden có qrels (query VI · kho EN)`)

  const rows: Row[] = existsSync(RAW) ? JSON.parse(readFileSync(RAW, "utf-8")) : []
  const done = new Set(rows.map((r) => r.qid))
  const todo = graded.filter((q) => !done.has(q.id))
  console.log(`  checkpoints: ${rows.length} câu đã xong, còn ${todo.length} câu`)

  // xếp lại pool theo thứ tự hạng NIM (điểm giảm dần); index thiếu/trùng lặp →
  // dedupe, cặp thiếu giữ thứ tự RRF phía sau (đúng ngữ nghĩa tie-break production)
  const reorder = (pool: string[], idxs: number[]): string[] => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const idx of idxs) {
      const sid = pool[idx]
      if (sid && !seen.has(sid)) {
        seen.add(sid)
        out.push(sid)
      }
    }
    for (const sid of pool) if (!seen.has(sid)) out.push(sid)
    return out
  }

  for (const [i, gq] of todo.entries()) {
    // pool top-20 sau RRF — đúng ngữ cảnh production của rerankCandidates
    const ret = (await retrieveForQuestions([{ q: gq.q, type: gq.type }], { domain: gq.domain })).perQuestion[0]
    const pool = ret.rankedSourceIds.slice(0, 20)
    const srcs = await db.source.findMany({
      where: { id: { in: pool } },
      select: { id: true, title: true, abstract: true },
    })
    const byId = new Map(srcs.map((s) => [s.id, s]))
    const passages = pool.map((sid) => {
      const s = byId.get(sid)
      return `${s?.title ?? sid}. ${(s?.abstract ?? "").slice(0, 200)}`
    })

    let orderB: string[] = pool,
      orderC: string[] = pool,
      latB = 0,
      latC = 0,
      errB: string | undefined,
      errC: string | undefined
    if (pool.length > 3) {
      // dữ cùng pool, chỉ đổi thứ tự — passages lấy theo pool (index = vị trí pool)
      const b = await rerankOrder(gq.q, passages, MODEL_B)
      if (b.order) {
        orderB = reorder(pool, b.order)
        latB = b.ms
      } else errB = b.err
      const c = await rerankOrder(gq.q, passages, MODEL_C)
      if (c.order) {
        orderC = reorder(pool, c.order)
        latC = c.ms
      } else errC = c.err
    }

    rows.push({ qid: gq.id, pool, orderB, orderC, latB, latC, errB, errC })
    if ((i + 1) % 5 === 0 || i + 1 === todo.length) {
      writeFileSync(RAW, JSON.stringify(rows))
      console.log(`  … ${i + 1}/${todo.length} câu (B ${Math.round(latB)}ms · C ${Math.round(latC)}ms)`)
    }
  }
  writeFileSync(RAW, JSON.stringify(rows))

  // ── tổng hợp từ TOÀN BỘ row (kể cả checkpoint của lần chạy trước) ──
  const byIdQ = new Map(GOLDEN_QUESTIONS.map((q) => [q.id, q]))
  const variants = {
    A: (r: Row) => r.pool,
    B: (r: Row) => r.orderB,
    C: (r: Row) => r.orderC,
  } as const
  const agg = (key: keyof typeof variants) => {
    const rs = rows.map((r) => {
      const g = byIdQ.get(r.qid)?.grades ?? {}
      const top6 = variants[key](r).slice(0, 6)
      return {
        rel6: top6.filter((sid) => (g[sid] ?? 0) >= 1).length / 6,
        hit2: top6.some((sid) => (g[sid] ?? 0) >= 2),
        ndcg: ndcg6(variants[key](r), g),
      }
    })
    const n = rs.length || 1
    return {
      n: rows.length,
      rel6: rs.reduce((s, r) => s + r.rel6, 0) / n,
      hit2: rs.filter((r) => r.hit2).length / n,
      ndcg: rs.reduce((s, r) => s + r.ndcg, 0) / n,
    }
  }
  const a = agg("A"),
    b = agg("B"),
    c = agg("C")
  const latB = rows.filter((r) => !r.errB && r.latB > 0)
  const latC = rows.filter((r) => !r.errC && r.latC > 0)
  const median = (xs: number[]) => (xs.length ? xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)] : 0)
  const medB = (median(latB.map((r) => r.latB)) / 1000).toFixed(1)
  const medC = (median(latC.map((r) => r.latC)) / 1000).toFixed(1)
  const errB = rows.filter((r) => r.errB).length
  const errC = rows.filter((r) => r.errC).length
  const pairs = (key: "B" | "C") =>
    rows.map((r) => {
      const g = byIdQ.get(r.qid)?.grades ?? {}
      const rel = (o: string[]) => o.slice(0, 6).filter((sid) => (g[sid] ?? 0) >= 1).length / 6
      return rel(variants[key](r)) - rel(r.pool)
    })
  const upB = pairs("B").filter((d) => d > 1e-9).length,
    downB = pairs("B").filter((d) => d < -1e-9).length
  const upC = pairs("C").filter((d) => d > 1e-9).length,
    downC = pairs("C").filter((d) => d < -1e-9).length
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`
  const pp = (d: number) => `${(d * 100).toFixed(1)}pp`

  const dateKey = new Date().toISOString().slice(0, 10)
  const md: string[] = []
  md.push(`# Rerank A/B — ${dateKey} (RG-4 · sau khi sửa model theo TB)`, "")
  md.push(`- ${rows.length} câu golden có qrels (query VI, kho EN — đánh giá thẳng rủi ro cross-lingual) · pool top-20 sau RRF, chỉ đổi thứ tự`)
  md.push(`- A = hiện trạng (thứ tự RRF TIER 0–1, 0 LLM call) · B = NIM \`${MODEL_B}\` · C = NIM \`${MODEL_C}\` (biến thể nhẹ, không có docs chính thức)`)
  md.push(`- Call NIM: B lỗi ${errB}/${rows.length} · C lỗi ${errC}/${rows.length}; latency trung vị B ~${medB}s · C ~${medC}s`, "")
  md.push("| Chỉ số | A (RRF) | B (NIM 8b) | C (NIM 1b) |", "|---|---|---|---|")
  md.push(`| relevance@6 (CHÍNH) | ${pct(a.rel6)} | **${pct(b.rel6)}** (${pp(b.rel6 - a.rel6)}) | ${pct(c.rel6)} (${pp(c.rel6 - a.rel6)}) |`)
  md.push(`| có nguồn grade-2 trong top-6 | ${pct(a.hit2)} | ${pct(b.hit2)} | ${pct(c.hit2)} |`)
  md.push(`| NDCG@6 | ${a.ndcg.toFixed(3)} | ${b.ndcg.toFixed(3)} | ${c.ndcg.toFixed(3)} |`)
  md.push(`| cặp cải thiện / tụt (so A) | — | ${upB}↑ / ${downB}↓ | ${upC}↑ / ${downC}↓ |`, "")
  const outFile = join(DIR, `rerank-ab-${dateKey}.md`)
  writeFileSync(outFile, md.join("\n"))

  console.log(`\n═══ Rerank A/B (${rows.length} câu VI) ═══`)
  console.log(`rel@6      A ${pct(a.rel6)} → B ${pct(b.rel6)} (${pp(b.rel6 - a.rel6)}) · C ${pct(c.rel6)} (${pp(c.rel6 - a.rel6)})`)
  console.log(`NDCG@6    A ${a.ndcg.toFixed(3)} → B ${b.ndcg.toFixed(3)} · C ${c.ndcg.toFixed(3)}`)
  console.log(`cặp       B ↑${upB} ↓${downB} · C ↑${upC} ↓${downC} · lỗi B ${errB} · C ${errC}`)
  console.log(`\n→ ${outFile}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
