// DUYỆT CỔNG 1 CHO 3 CHARTER (TB chỉ thị phiên này):
//   - IDEA-2026-11-143 Semantic caching GPTCache (ch6 Router, Agentic RAG)
//   - IDEA-2026-11-144 Tự viết pipeline từng mảnh vs LlamaIndex/LangGraph/Haystack (ch0)
//   - IDEA-2026-11-146 Self-Ask + ReAct — hai hệ phân rã gốc vs IRCoT (ch6)
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-143-146.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-143", // Semantic caching GPTCache — ch6 Router, Agentic RAG
  "IDEA-2026-11-144", // Tự xây vs framework — ch0 Bản đồ tiến hoá RAG
  "IDEA-2026-11-146", // Self-Ask + ReAct — ch6, nền của agentic RAG
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-143": // Semantic caching — cache câu hỏi theo NGHĨA chứ không theo chữ
    "Nếu dựng thật, bắt đầu từ đâu: theo hệ GPTCache (arXiv 2303.06735, 2023) — luồng 3 lớp: embed câu hỏi bằng model rẻ, tra láng giềng gần nhất trong cache bằng ANN (FAISS/HNSW), bộ đánh giá tương đồng quyết định trả lời từ cache hay chạy pipeline đầy đủ; tham số quyết định chất lượng là ngưỡng tương đồng để coi hai câu là 'cùng nghĩa' — đặt thấp thì tiết kiệm nhiều nhưng trả lời lạc đề, đặt sát 1.0 thì cache gần như không bao giờ trúng; bẫy phổ biến là cache poisoning (câu trả lời xấu được cache rồi bị tái sử dụng cho cả cụm câu tương tự) và staleness khi kho tư liệu đổi khiến câu 'trùng' cũ giờ cần dữ liệu mới — đo hit-rate theo từng ngưỡng cắt trên cache embed câu hỏi thủ công 256 câu của toà soạn, vẽ đường đánh đổi tiết kiệm ∝ sai lệch chủ đề, và tách rõ cache embedding câu hỏi (rẻ, không tính budget LLM) với cache câu trả lời LLM (đắt, dính ngân sách dự án).",
  "IDEA-2026-11-144": // Tự xây từng mảnh vs framework — tự nghiệm của chính toà soạn
    "Nếu dựng thật, bắt đầu từ đâu: đây là bài tự nghiệm của chính toà soạn — scope đã ghi rõ mọi con số rút từ trải nghiệm vận hành thật của THE SOURCE, không phóng đại từ paper ngoài; trục so sánh từng mảnh: step machine idempotent + JobStep tự viết so với graph state LangGraph (checkpoint, human-in-the-loop, replay giữa pha), retrieval nhiều tier tự dựng so với LlamaIndex (query engine, router, ingestion node sẵn), pipeline 6 pha + publisher Blogger tự viết so với Haystack (component hoá, eval harness tích hợp); tham số quyết định là chi phí kiểm soát: LLM budget theo dự án có đếm từng lượt, restart giữa chừng không mất bước nhờ idempotent key, observability tự add (bộ đếm lượt gọi, trung vị thời gian từng bước); cái framework cho miễn phí và cái tự viết phải trả bằng giờ bảo trì — bẫy phổ biến là tự viết đến đoạn multi-modal, worker phân tán hay eval harness thì phải viết lại cả thư viện; ranh giới 'không còn đáng' là khi nhu cầu vượt khỏi 1 server PM2 + 1 DB — dồn công sức lấy ví dụ vận hành thật của toà soạn (bão 429, restart giữa job, duyệt 2 cổng tay) và ghi rõ điều kiện chuyển sang framework thay vì phán đápán chung chung.",
  "IDEA-2026-11-146": // Self-Ask + ReAct — hai hệ phân rã gốc, đối chiếu IRCoT của bài FLARE
    "Nếu dựng thật, bắt đầu từ đâu: hai paper gốc — Self-Ask (arXiv 2210.03350, Press et al. 2022): prompt ép model tự tách câu multi-hop thành câu con ('follow-up questions') rồi tra từng câu con, đo compositionality gap (tỷ lệ model biết từng câu hỏi con nhưng trượt câu tổng hợp); ReAct (arXiv 2210.03629, Yao et al. 2022): vòng thought-action-observation — model tự quyết hành động tìm kiếm xen giữa suy luận, quan sát quay lại điều chỉnh hướng tiếp; khác IRCoT (đã nhắc trong bài FLARE của toà soạn) chỗ IRCoT truy xuất theo từng câu của chain-of-thought viết trước, còn Self-Ask/ReAct để model tự sinh bước phân rã/hành động — nền cho MegaRAG, Search-o1 sau này; tham số quyết định chất lượng là độ sâu phân rã cho phép (số câu con / số vòng action) trước khi ép thu; bẫy phổ biến: Self-Ask cam kết sai hướng ngay từ câu con đầu — mọi câu con sau đi theo hướng sai không có cơ chế tự sửa, ReAct thì observation phản hồi kịp nên xoay hướng được giữa chừng nhưng cũng dễ loanh quanh không hội tụ — đo compositionality gap trước/sau Self-Ask, đếm số lượt tra trung bình mỗi câu, tỷ lệ 'sai hướng sớm' (lần tra đầu không chứa chứng cứ đúng), và đối chiếu với bài FLARE/DRAGIN đã có để đặt hai cơ chế này đúng chỗ trên trục tự phân rã.",
}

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
    select: { id: true, status: true, createdAt: true, finishedAt: true, cronRunId: true },
  })
}

console.log(`[c1-143-146] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
let doneCount = 0
let postCount = 0

// SINGLE-FLIGHT toàn cục: còn job research nào đang chạy thì lượt này chỉ poll
const anyRunningResearch = await db.job.findFirst({
  where: { jobType: "research", status: "running" },
  select: { id: true, projectId: true, createdAt: true },
})
if (anyRunningResearch) {
  const rp = await db.project.findUnique({ where: { id: anyRunningResearch.projectId ?? "" }, select: { code: true } })
  const runStep = await db.jobStep.findFirst({ where: { jobId: anyRunningResearch.id, status: "running" }, select: { name: true } })
  console.log(`[c1-143-146] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-143-146] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
    break
  }
  const p = await db.project.findUnique({
    where: { code },
    select: { id: true, status: true, chapter: { select: { order: true, title: true } } },
  })
  if (!p) {
    console.log(`[${code}] ✗ không tìm thấy`)
    continue
  }
  const arts = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { status: true, title: true, wordCount: true },
  })
  const packaged = arts.find((a) => a.status === "pending_gate2")
  if (packaged) {
    console.log(`[${code}] ✓ XONG (đang chờ TB tại Cổng 2) — ${packaged.wordCount ?? "?"} từ — ${packaged.title.slice(0, 70)}`)
    doneCount++
    continue
  }
  const pastGate2 = arts.find((a) => ["approved", "scheduled", "published", "rejected"].includes(a.status))
  if (pastGate2) {
    console.log(`[${code}] ✓ XONG (TB đã xử lý tại Cổng 2 — ${pastGate2.status}) — ${pastGate2.title.slice(0, 70)}`)
    doneCount++
    continue
  }

  // 1) duyệt Cổng 1 nếu chưa (TB chỉ thị phiên này)
  if (p.status === "pending_gate1") {
    const put = await api(`/api/projects/${p.id}/settings`, "PUT", { angles: [BUILD_ANGLES[code]] })
    console.log(`[${code}] settings angle → ${put.ok ? "OK" : `LỖI ${put.status}: ${put.text}`}`)
    const gate = await api("/api/gates", "POST", { gate: 1, entityId: p.id, decision: "approve" })
    console.log(`[${code}] ${gate.ok ? "CỔNG 1 ĐÃ DUYỆT → ACTIVE (chờ TB chỉ có ở Cổng 2)" : `✗ duyệt Cổng 1 LỖI ${gate.status}: ${gate.text}`}`)
    if (!gate.ok) continue
  } else if (p.status !== "active") {
    console.log(`[${code}] ✗ trạng thái lạ: ${p.status} — bỏ qua`)
    continue
  }

  // 2) chạy / tiếp nối pha research cho riêng đề tài
  let job = await latestResearchJob(p.id)
  if (job && job.status === "running") {
    const anyRunningStep = await db.jobStep.findFirst({
      where: { jobId: job.id, status: "running" },
      select: { name: true },
    })
    if (anyRunningStep) {
      console.log(`[${code}] job ${job.id.slice(0, 8)} đang chạy bước "${anyRunningStep.name}" — poll chờ…`)
      while (left() > 45_000) {
        await sleep(15_000)
        job = await latestResearchJob(p.id)
        if (!job || job.status !== "running") break
      }
    }
  }

  job = await latestResearchJob(p.id)
  const currentArts = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { status: true },
  })
  if (currentArts.some((a) => a.status === "pending_gate2")) {
    console.log(`[${code}] ✓ XONG trong lúc poll`)
    doneCount++
    continue
  }
  if (job && job.status === "running") {
    console.log(`[${code}] vẫn đang chạy phía server (hết ngân sách lượt này) — lượt sau poll tiếp`)
    continue
  }

  // job đóng nhưng bài chưa packaged → POST tiếp nối (step machine tự nối tiếp ↷)
  const runningNow = await db.job.findFirst({
    where: { jobType: "research", status: "running" },
    select: { id: true, projectId: true },
  })
  if (runningNow && runningNow.projectId !== p.id) {
    console.log(`[${code}] chờ job khác đang chạy — lượt sau xử lý tiếp`)
    continue
  }
  if (job && job.status !== "running" && job.finishedAt && Date.now() - job.finishedAt.getTime() < COOLDOWN_MS) {
    const cooled = Math.ceil((COOLDOWN_MS - (Date.now() - job.finishedAt.getTime())) / 60000)
    console.log(`[${code}] job trước đóng ${Math.round((Date.now() - job.finishedAt.getTime()) / 60000)}' trước — nghỉ bão 429 thêm ~${cooled}'`)
    continue
  }
  if (postCount >= POST_LIMIT) {
    console.log(`[${code}] đã POST đủ ${POST_LIMIT} lần lượt này — lượt sau`)
    continue
  }
  postCount++
  console.log(`[${code}] POST /api/pipeline research… (chương ${p.chapter?.order} — ${p.chapter?.title?.slice(0, 50)})`)
  try {
    const r = await api("/api/pipeline", "POST", { phase: "research", projectId: p.id })
    console.log(`[${code}] pipeline ${r.ok ? "200" : `LỖI ${r.status}`} — ${r.text.slice(0, 220)}`)
  } catch (e) {
    console.log(`[${code}] fetch cắt (server vẫn chạy tiếp): ${(e as Error).message.slice(0, 80)}`)
  }
  const after = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { status: true, wordCount: true, title: true },
  })
  for (const a of after) console.log(`[${code}] bài giờ: ${a.status} · ${a.wordCount ?? "?"} từ — ${a.title.slice(0, 70)}`)
  if (after.some((a) => a.status === "pending_gate2")) {
    console.log(`[${code}] ✓ ĐẾN CỔNG 2 — chờ TB duyệt tay`)
    doneCount++
  }
}

console.log(`[c1-143-146] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
