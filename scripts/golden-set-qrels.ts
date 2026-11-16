// GOLDEN SET QRELS (RB 8.2) — ground truth bằng LLM-as-judge, rubric CỐ ĐỊNH 3 mức.
//
// Pool ứng viên mỗi câu = union kết quả các đường retrieval thuần (v2 pure + v1
// shadow + kgpath cho câu nhân quả + global cho câu dự báo) — bảo đảm mọi nguồn
// mà MỘT TRONG HAI hệ có thể trả về đều được chấm, tránh qrels thiên vị hệ nào.
//
// Judge prompt ĐÓNG BĂNG (không đổi giữa các lượt — RB 8.2); model + số call ghi
// vào metadata. TB spot-check 10% (8 câu) qua docs/golden/spot-check.md — sai
// lệch > 20% thì chỉnh rubric TRƯỚC khi tin số liệu.
//
// Chạy: unset DATABASE_URL && bun scripts/golden-set-qrels.ts
// (idempotent: câu đã chấm ở qrels.json được bỏ qua — chạy lại chỉ bù phần thiếu)
import { PrismaClient } from "@prisma/client"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { retrieveForQuestions, shadowV1ForQuestions, kgPathList, embedQueryCached } from "../src/lib/retrieval"
import { llmJson, parseJsonLoose } from "../src/lib/agents/llm"
import { brain } from "../src/lib/agents/llm"

const db = new PrismaClient()
const DIR = join(process.cwd(), "docs", "golden")
const GOLDEN = join(DIR, "golden-set.json")
const QRELS = join(DIR, "qrels.json")

const JUDGE_VERSION = "rubric-3muc-v1" // froze — đổi rubric thì đổi version (RB 8.2)

// Bun mặc định THOÁT tiến trình khi có unhandledRejection — SDK z-ai đôi khi để
// rejection rơi rớt nội bộ khi API trả 429 (không đi vào await của script) →
// tiến trình chết oan giữa chừng dù có try/catch (đã thấy 15/11). Bắt ở tầng
// process để vòng retry của judgeWithRetry lo phần còn lại.
process.on("unhandledRejection", (r: unknown) => {
  console.warn("⚠ unhandledRejection (đã nuốt, retry sẽ lo):", (r as Error)?.message?.slice(0, 100) ?? String(r))
})

// Gọi judge có tự retry ngoài + nghỉ giữa các câu — SDK đôi khi để 429 thoát
// khỏi vòng retry bên trong (đã thấy tiến trình chết vì vậy 15/11). Trả null
// khi vẫn fail sau `tries` lượt — câu đó bỏ qua, lượt chạy sau tự bù.
async function judgeWithRetry(messages: { role: "user" | "assistant"; content: string }[], tries = 3): Promise<{ grades?: { id: string; grade: number }[] } | null> {
  let lastErr: unknown = null
  for (let t = 1; t <= tries; t++) {
    try {
      return await llmJson<{ grades?: { id: string; grade: number }[] }>({ projectId: null, jsonMode: true, messages })
    } catch (e) {
      lastErr = e
      const msg = (e as Error).message || ""
      if (t < tries) {
        const wait = msg.includes("429") ? 45_000 : 12_000 * t
        console.log(`  … lượt ${t} lỗi (${msg.slice(0, 60)}) — chờ ${wait / 1000}s rồi thử lại`)
        await new Promise((r) => setTimeout(r, wait))
      }
    }
  }
  console.warn(`  ⚠ bỏ qua sau ${tries} lượt: ${(lastErr as Error)?.message?.slice(0, 90) ?? "?"}`)
  return null
}

// fallback thô: gọi thẳng SDK (không qua llm.ts) khi llmJson vẫn chết — chỉ dùng
// cho judge vì đây là call hệ thống (không tính budget project)
async function judgeRawFallback(messages: { role: "user" | "assistant"; content: string }[]): Promise<{ grades?: { id: string; grade: number }[] } | null> {
  try {
    const zai = await brain()
    const completion = await zai.chat.completions.create({
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      thinking: { type: "disabled" },
    })
    const content = completion.choices[0]?.message?.content
    if (!content) return null
    return parseJsonLoose<{ grades?: { id: string; grade: number }[] }>(content)
  } catch {
    return null
  }
}

type Golden = { questions: { id: string; domain: string; q: string; type: string; origin: string }[] }

async function main() {
  if (!existsSync(GOLDEN)) throw new Error("Chưa có golden-set.json — chạy golden-set-build.ts trước")
  const golden = JSON.parse(readFileSync(GOLDEN, "utf-8")) as Golden

  type Qrels = {
    judgeVersion: string
    createdAt: string
    callCount: number
    grades: Record<string, Record<string, number>> // qid → sourceId → 0|1|2
  }
  let qrels: Qrels = { judgeVersion: JUDGE_VERSION, createdAt: new Date().toISOString(), callCount: 0, grades: {} }
  if (existsSync(QRELS)) {
    const prior = JSON.parse(readFileSync(QRELS, "utf-8")) as Qrels
    if (prior.judgeVersion === JUDGE_VERSION) {
      qrels = prior
      console.log(`↷ resume: đã có ${Object.keys(prior.grades).length}/${golden.questions.length} câu từ lượt trước`)
    }
  }

  const srcCache = new Map<string, { title: string; abstract: string | null; doi: string | null; venue: string | null }>()
  async function loadSources(ids: string[]) {
    const missing = ids.filter((id) => !srcCache.has(id))
    if (missing.length) {
      const rows = await db.source.findMany({ where: { id: { in: missing } }, select: { id: true, title: true, abstract: true, doi: true, venue: true } })
      for (const r of rows) srcCache.set(r.id, r)
    }
  }

  let callBudgetLog = qrels.callCount
  const todo = golden.questions.filter((q) => !qrels.grades[q.id] || Object.keys(qrels.grades[q.id]).length === 0)
  console.log(`── qrels · ${todo.length} câu cần chấm (${golden.questions.length - todo.length} đã xong)`)

  let done = 0
  for (const gq of todo) {
    // ── pool: union mọi đường thuần có thể trả về cho câu này
    const q = { q: gq.q, type: gq.type }
    const v2 = (await retrieveForQuestions([q], { domain: gq.domain })).perQuestion[0]
    const v1 = (await shadowV1ForQuestions([q]))[0]
    let kgpath: string[] = []
    if (gq.type === "nhân quả") kgpath = (await kgPathList(gq.q, { qv: await embedQueryCached(gq.q) })).sourceIds.slice(0, 8)
    const pool = [
      ...new Set([
        ...v2.rankedSourceIds.slice(0, 10),
        ...v1.rankedSourceIds.slice(0, 6),
        ...kgpath,
        ...v2.lists.lexical.slice(0, 6),
        ...v2.lists.neighbors.slice(0, 4),
        ...v2.lists.global.slice(0, 6),
      ]),
    ].slice(0, 16)
    if (pool.length === 0) {
      qrels.grades[gq.id] = {}
      continue
    }
    await loadSources(pool)

    // ── judge 1 call cho cả pool (rubric đóng băng)
    const lines = pool
      .map((sid, i) => {
        const s = srcCache.get(sid)
        if (!s) return null
        return `s${i + 1} || ${s.title} || ${(s.abstract ?? "").slice(0, 240).replace(/\s+/g, " ")}`
      })
      .filter(Boolean)
      .join("\n")
    const judgeMsgs = [
      {
        role: "assistant" as const,
        content:
          `Bạn là JUDGE ĐỘC LẬP của The Source (${JUDGE_VERSION}). Chấm mức liên quan của TỪNG nguồn nghiên cứu với ` +
          "CÂU HỎI NGHIÊN CỨU theo rubric CỐ ĐỊNH 3 mức:\n" +
          "2 = LIÊN QUAN CHẶT — nguồn trả lời TRỰC TIẾP trọng tâm câu hỏi (đúng bằng chứng/phương pháp mà câu hỏi cần)\n" +
          "1 = LIÊN QUAN MỘT PHẦN — cùng chủ đề, bổ trợ bối cảnh nhưng không trả lời trực tiếp\n" +
          "0 = KHÔNG LIÊN QUAN — khác chủ đề hoặc chỉ trùng vài từ khoá chung chung\n" +
          "Chỉ dựa vào title + abstract đưa vào. KHÔNG suy diễn từ thứ tự. KHÔNG ưu tiên nguồn abstract dài. " +
          'Trả JSON: {"grades": [{"id": "s1", "grade": 0}, ...]} — đủ MỌI nguồn, grade chỉ 0|1|2.',
      },
      { role: "user" as const, content: `CÂU HỎI: ${gq.q}\n\nNGUỒN:\n${lines}` },
    ]
    let out = await judgeWithRetry(judgeMsgs)
    if (!out || !out.grades) out = await judgeRawFallback(judgeMsgs)
    if (!out || !out.grades) {
      console.warn(`  ⚠ ${gq.id} judge lỗi sau mọi lượt — sẽ thử lại lượt chạy sau`)
      continue
    }
    callBudgetLog++
    const grades: Record<string, number> = {}
    for (const r of out.grades) {
      const m = /^s(\d+)$/.exec(r.id)
      if (!m) continue
      const sid = pool[Number(m[1]) - 1]
      if (sid) grades[sid] = Math.max(0, Math.min(2, Math.round(Number(r.grade) || 0)))
    }
    qrels.grades[gq.id] = grades
    // nhịp nghỉ nhẹ giữa các câu — tránh burst 429 (đã thấy 15/11)
    await new Promise((r) => setTimeout(r, 2000))

    done++
    if (done % 10 === 0) {
      qrels.callCount = callBudgetLog
      writeFileSync(QRELS, JSON.stringify(qrels, null, 2))
      console.log(`  … ${done}/${todo.length} câu chấm xong (đã lưu tạm)`)
    }
  }

  qrels.createdAt = new Date().toISOString()
  qrels.callCount = callBudgetLog
  writeFileSync(QRELS, JSON.stringify(qrels, null, 2))

  // ── spot-check 10% (8 câu) cho TB đối chiếu (RB 8.2)
  const graded = golden.questions.filter((q) => qrels.grades[q.id])
  const picks = graded.filter((_, i) => i % Math.max(1, Math.floor(graded.length / 8)) === 0).slice(0, 8)
  const md: string[] = [
    "# Golden set — spot-check 10% cho TB (RB 8.2)",
    "",
    `> Đối chiếu nhanh judge vs con người: đọc từng câu hỏi + 3–5 nguồn cấp cao nhất; nếu judge chấm lệch > 20% số cặp`,
    `> thì rubric phải chỉnh trước khi dùng qrels chốt ngưỡng. Judge: ${JUDGE_VERSION} · tạo: ${qrels.createdAt.slice(0, 16)}`,
    "",
  ]
  for (const p of picks) {
    md.push(`## ${p.id} · [${p.type}] · ${p.domain}`, "", `**Câu hỏi:** ${p.q}`, "")
    const entries = Object.entries(qrels.grades[p.id] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
    for (const [sid, grade] of entries) {
      const s = srcCache.get(sid)
      const title = s?.title ?? (await db.source.findUnique({ where: { id: sid }, select: { title: true } }))?.title ?? sid
      md.push(`- [${grade}] ${title}`)
    }
    md.push("")
  }
  writeFileSync(join(DIR, "spot-check.md"), md.join("\n"))

  const totalPairs = Object.values(qrels.grades).reduce((s, g) => s + Object.keys(g).length, 0)
  const dist = { 0: 0, 1: 0, 2: 0 }
  for (const g of Object.values(qrels.grades)) for (const v of Object.values(g)) dist[v as 0 | 1 | 2]++
  console.log(`\n── XONG qrels: ${Object.keys(qrels.grades).length}/${golden.questions.length} câu · ${totalPairs} cặp chấm`)
  console.log(`   phân bố grade: ${JSON.stringify(dist)} · LLM calls: ${callBudgetLog}`)
  console.log(`   → ${QRELS}\n   → ${join(DIR, "spot-check.md")} (TB đối chiếu)`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
