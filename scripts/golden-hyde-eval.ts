// RG-2 (RAGS-02 · 24/11) — HYDE A/B OFFLINE trên golden set (hồ sơ mục 3.5):
// rel@6 nhóm MÔ TẢ (28 câu có qrels) — bật/tắt HyDE trên cùng snapshot.
//
// Cơ chế: mỗi câu mô tả golden → sinh tài liệu giả định ~120 từ EN qua GLM
// (z-ai TRỰC TIẾP — KHÔNG qua chargeLlm: call đo offline không đếm budget
// charter, đúng quy tắc roadmap TIER 3 "đo offline theo đợt") → cache vào
// docs/golden/hyde-docs.json (idempotent — chạy lại dùng cache) → với mỗi câu
// chạy retrieveForQuestions 2 lần (không hydeText / có hydeText) → so rel@6.
//
// Chạy: unset DATABASE_URL && bun scripts/golden-hyde-eval.ts
import { PrismaClient } from "@prisma/client"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { retrieveForQuestions } from "../src/lib/retrieval"
import { brain } from "../src/lib/agents/llm"
import { parseJsonLoose } from "../src/lib/agents/llm"

const db = new PrismaClient()
const DIR = join(process.cwd(), "docs", "golden")

type GoldenQ = { id: string; domain: string; q: string; type: string }
type Qrels = { judgeVersion: string; grades: Record<string, Record<string, number>> }

// Prompt đồng bộ tinh thần với hydeAbstracts() trong researcher.ts (gộp nhiều câu 1 call)
async function genHydeDocs(queries: string[]): Promise<string[]> {
  const zai = await brain()
  const completion = await zai.chat.completions.create({
    messages: [
      {
        role: "assistant",
        content:
          "Với mỗi câu hỏi nghiên cứu dưới đây, viết 1 ABSTRACT GIẢ ĐỊNH của bài báo lý tưởng trả lời đúng câu đó — " +
          "tiếng Anh, khoảng 120 từ, cấu trúc như abstract thật: bối cảnh (1–2 câu) → phương pháp/khía cạnh chính → " +
          "kết quả định lượng cụ thể → hệ quả. Dùng thuật ngữ chuyên ngành chuẩn để văn phong khớp abstract trong kho. " +
          "Đây là tài liệu GIẢ ĐỊNH cho truy vấn — không cần đúng số liệu thật. " +
          'Trả JSON: {"docs": ["abstract 1", "abstract 2", ...]} — đúng số lượng và thứ tự câu hỏi.',
      },
      { role: "user", content: queries.map((q, i) => `${i + 1}. ${q}`).join("\n") },
    ],
    thinking: { type: "disabled" },
  })
  const raw = completion.choices[0]?.message?.content ?? ""
  const out = parseJsonLoose<{ docs?: string[] }>(raw)
  return (out.docs ?? []).filter((d) => typeof d === "string" && d.length > 200)
}

async function main() {
  const golden = JSON.parse(readFileSync(join(DIR, "golden-set.json"), "utf-8")) as { questions: GoldenQ[] }
  const qrels = JSON.parse(readFileSync(join(DIR, "qrels.json"), "utf-8")) as Qrels
  const graded = golden.questions.filter((q) => qrels.grades[q.id] && Object.keys(qrels.grades[q.id]).length > 0)
  const desc = graded.filter((q) => q.type === "mô tả")
  console.log(`── HyDE A/B · ${desc.length} câu mô tả (có qrels) · judge ${qrels.judgeVersion}`)
  if (desc.length === 0) throw new Error("Không có câu mô tả nào đã chấm")

  // 1) sinh / nạp cache tài liệu giả định (batch 5 câu/call)
  const cachePath = join(DIR, "hyde-docs.json")
  const cache: Record<string, string> = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf-8")) : {}
  const todo = desc.filter((q) => !cache[q.id])
  for (let i = 0; i < todo.length; i += 5) {
    const batch = todo.slice(i, i + 5)
    const docs = await genHydeDocs(batch.map((q) => q.q))
    batch.forEach((q, j) => {
      if (docs[j]) cache[q.id] = docs[j]
    })
    writeFileSync(cachePath, JSON.stringify(cache, null, 2))
    console.log(`  hyde sinh ${Math.min(i + 5, todo.length)}/${todo.length} (cache đã ghi)`)
    await new Promise((r) => setTimeout(r, 2000)) // nhịp hoà LLM
  }
  const withDoc = desc.filter((q) => cache[q.id])
  console.log(`  ${withDoc.length}/${desc.length} câu có tài liệu giả định (≥200 ký tự)`)

  // 2) A/B mỗi câu: không HyDE vs có HyDE (cùng snapshot, cùng router)
  const grade = (qid: string, sid: string) => qrels.grades[qid]?.[sid] ?? 0
  type Row = { qid: string; ab: "A" | "B"; rel6: number; hit2: boolean; returned: number }
  const rows: Row[] = []
  for (const [i, gq] of withDoc.entries()) {
    const base = (await retrieveForQuestions([{ q: gq.q, type: gq.type }], { domain: gq.domain })).perQuestion[0]
    const hyde = (
      await retrieveForQuestions([{ q: gq.q, type: gq.type, hydeText: cache[gq.id] }], { domain: gq.domain })
    ).perQuestion[0]
    for (const [ab, ranked] of [
      ["A", base.rankedSourceIds],
      ["B", hyde.rankedSourceIds],
    ] as const) {
      const top6 = ranked.slice(0, 6)
      rows.push({
        qid: gq.id,
        ab,
        rel6: top6.filter((sid) => grade(gq.id, sid) >= 1).length / 6,
        hit2: top6.some((sid) => grade(gq.id, sid) >= 2),
        returned: ranked.length,
      })
    }
    if ((i + 1) % 10 === 0) console.log(`  … ${i + 1}/${withDoc.length} câu`)
  }

  const agg = (ab: "A" | "B") => {
    const rs = rows.filter((r) => r.ab === ab)
    return {
      n: rs.length,
      rel6: rs.reduce((s, r) => s + r.rel6, 0) / rs.length,
      hit2: rs.filter((r) => r.hit2).length / rs.length,
      returned: rs.reduce((s, r) => s + r.returned, 0) / rs.length,
    }
  }
  const a = agg("A")!
  const b = agg("B")!
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`

  // số câu cải thiện / tụt (theo cặp)
  const pairs = withDoc.map((q) => ({
    q,
    a: rows.find((r) => r.qid === q.id && r.ab === "A")!.rel6,
    b: rows.find((r) => r.qid === q.id && r.ab === "B")!.rel6,
  }))
  const up = pairs.filter((p) => p.b > p.a + 1e-9).length
  const down = pairs.filter((p) => p.b < p.a - 1e-9).length

  const md: string[] = []
  const dateKey = new Date().toISOString().slice(0, 10)
  md.push(`# HyDE A/B — ${dateKey} (RG-2 · RAGS-02)`, "")
  md.push(`- Nhóm MÔ TẢ golden đã chấm: ${withDoc.length} câu (đều có tài liệu giả định ~120 từ EN, cache \`hyde-docs.json\`)`)
  md.push(`- A = hiện trạng (không HyDE) · B = HyDE (danh sách RRF thứ 6, embed passage) — cùng snapshot, 0 call ngoài sinh tài liệu`)
  md.push(`- Tiêu chí hồ sơ mục 3.5: rel@6 mô tả tăng ≥ +2pp; chi phí pipeline thật (call/project) theo dõi qua shadow`, "")
  md.push("| Chỉ số | A (không HyDE) | B (HyDE) | Δ |", "|---|---|---|---|")
  md.push(`| relevance@6 (CHÍNH) | ${pct(a.rel6)} | **${pct(b.rel6)}** | ${((b.rel6 - a.rel6) * 100).toFixed(1)}pp |`)
  md.push(`| có nguồn grade-2 trong top-6 | ${pct(a.hit2)} | ${pct(b.hit2)} | ${((b.hit2 - a.hit2) * 100).toFixed(1)}pp |`)
  md.push(`| số nguồn trung bình | ${a.returned.toFixed(1)} | ${b.returned.toFixed(1)} | — |`)
  md.push(`| câu cải thiện / tụt (cặp) | — | ${up}↑ / ${down}↓ | — |`)
  md.push("")
  const outFile = join(DIR, `hyde-ab-${dateKey}.md`)
  writeFileSync(outFile, md.join("\n"))

  console.log(`\n═══ HyDE A/B (${withDoc.length} câu mô tả) ═══`)
  console.log(`rel@6      A ${pct(a.rel6)} → B ${pct(b.rel6)}  (${((b.rel6 - a.rel6) * 100).toFixed(1)}pp)`)
  console.log(`grade-2/6  A ${pct(a.hit2)} → B ${pct(b.hit2)}`)
  console.log(`cặp        ↑${up} ↓${down}`)
  console.log(`\n→ ${outFile}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
