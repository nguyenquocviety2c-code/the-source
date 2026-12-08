// TIẾP NỐI 3 BÀI A2 KẸT REVISION (Step-Back 136 · DSPy 142 · GPTCache 143 — a2 theo angle TB):
// POST research từng đề tài → nhánh revision-rewrite của pipeline (phases.ts:432) viết lại
// → factcheck → editorial → gate2_package → bài lên pending_gate2 — DỪNG ĐÓ chờ TB duyệt tay.
// QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-a2-revision.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1)
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-136", // Step-Back a2
  "IDEA-2026-11-142", // DSPy a2
  "IDEA-2026-11-143", // GPTCache a2
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const left = () => BUDGET_MS - (Date.now() - t0)

async function api(path: string, method: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(Math.min(FETCH_MS, Math.max(60_000, left()))),
  })
  const text = await res.text()
  return { ok: res.ok, status: res.status, text: text.slice(0, 400) }
}

async function latestResearchJob(projectId: string) {
  return db.job.findFirst({
    where: { jobType: "research", projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, finishedAt: true },
  })
}

console.log(`[c1-a2] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
let doneCount = 0
let postCount = 0

const anyRunning = await db.job.findFirst({ where: { jobType: "research", status: "running" } })
if (anyRunning) console.log(`[c1-a2] single-flight: job ${anyRunning.id.slice(0, 8)} đang chạy — lượt này chỉ poll`)

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-a2] hết ngân sách — kết thúc lượt")
    break
  }
  const p = await db.project.findUnique({ where: { code }, select: { id: true, status: true } })
  if (!p || p.status !== "active") {
    console.log(`[${code}] ✗ trạng thái lạ: ${p?.status ?? "không có"} — bỏ qua`)
    continue
  }
  const arts = await db.article.findMany({
    where: { projectId: p.id, lang: "en", parentArticleId: null },
    select: { id: true, status: true, title: true, wordCount: true },
    orderBy: { updatedAt: "desc" },
  })
  const a2 = arts.find((a) => a.status === "revision") // bài a2 kẹt revision (mới nhất)
  const packaged = arts.find((a) => a.status === "pending_gate2")
  if (packaged) {
    console.log(`[${code}] ✓ XONG — ${packaged.wordCount ?? "?"} từ — ${packaged.title.slice(0, 65)}`)
    doneCount++
    continue
  }
  if (!a2) {
    console.log(`[${code}] ✗ không còn bài revision — bỏ qua`)
    continue
  }
  console.log(`[${code}] bài kẹt: ${a2.status} · ${a2.wordCount ?? "?"} từ — ${a2.title.slice(0, 65)}`)

  // poll job đang chạy (nếu có, của chính project này)
  let job = await latestResearchJob(p.id)
  const runningNow = await db.job.findFirst({ where: { jobType: "research", status: "running" }, select: { id: true, projectId: true } })
  if (job && job.status === "running") {
    console.log(`[${code}] job ${job.id.slice(0, 8)} đang chạy — poll chờ…`)
    while (left() > 45_000) {
      await sleep(15_000)
      job = await latestResearchJob(p.id)
      if (!job || job.status !== "running") break
      const a2now = await db.article.findUnique({ where: { id: a2.id }, select: { status: true } })
      if (a2now?.status === "pending_gate2") break
    }
    const a2now = await db.article.findUnique({ where: { id: a2.id }, select: { status: true, wordCount: true } })
    if (a2now?.status === "pending_gate2") {
      console.log(`[${code}] ✓ ĐẾN CỔNG 2 — ${a2now.wordCount ?? "?"} từ`)
      doneCount++
      continue
    }
  }
  if (runningNow && runningNow.projectId !== p.id) {
    console.log(`[${code}] job khác đang chạy — lượt sau`)
    continue
  }
  if (job && job.status !== "running" && job.finishedAt && Date.now() - job.finishedAt.getTime() < COOLDOWN_MS) {
    const cooled = Math.ceil((COOLDOWN_MS - (Date.now() - job.finishedAt.getTime())) / 60000)
    console.log(`[${code}] job trước đóng ${Math.round((Date.now() - job.finishedAt.getTime()) / 60000)}' — nghỉ bão 429 ~${cooled}'`)
    continue
  }
  if (postCount >= POST_LIMIT) {
    console.log(`[${code}] đã POST đủ lượt này — lượt sau`)
    continue
  }
  postCount++
  console.log(`[${code}] POST /api/pipeline research…`)
  try {
    const r = await api("/api/pipeline", "POST", { phase: "research", projectId: p.id })
    console.log(`[${code}] pipeline ${r.ok ? "200" : `LỖI ${r.status}`} — ${r.text.slice(0, 220)}`)
  } catch (e) {
    console.log(`[${code}] fetch cắt (server vẫn chạy tiếp): ${(e as Error).message.slice(0, 80)}`)
  }
  const a2after = await db.article.findUnique({ where: { id: a2.id }, select: { status: true, wordCount: true } })
  console.log(`[${code}] bài giờ: ${a2after?.status} · ${a2after?.wordCount ?? "?"} từ`)
  if (a2after?.status === "pending_gate2") {
    console.log(`[${code}] ✓ ĐẾN CỔNG 2 — chờ TB duyệt tay`)
    doneCount++
  }
}

console.log(`[c1-a2] lượt này: ${doneCount}/${RUN_ORDER.length} xong`)
if (doneCount >= RUN_ORDER.length) console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
