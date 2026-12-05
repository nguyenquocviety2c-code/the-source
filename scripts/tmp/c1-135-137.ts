// DUYỆT CỔNG 1 CHO 3 CHARTER (TB chỉ thị phiên này):
//   - IDEA-2026-11-135 Search-o1 — pause-reason-search-resume (ch6 Router, Agentic RAG)
//   - IDEA-2026-11-136 Step-back prompting — lùi 1 bậc hỏi tổng quát rồi tra (ch1 Biến đổi truy vấn)
//   - IDEA-2026-11-137 SiReRAG — đơn vị đa hạt + semantic triple (ch4 Cây tóm tắt & đồ thị tri thức)
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-135-137.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-135", // Search-o1 — ch6 Router, retrieve chủ động & Agentic RAG
  "IDEA-2026-11-136", // Step-back prompting — ch1 Biến đổi truy vấn
  "IDEA-2026-11-137", // SiReRAG — ch4 Cây tóm tắt & đồ thị tri thức
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-135": // Search-o1 — xen search vào giữa chuỗi suy luận reasoning model
    "Nếu dựng thật, bắt đầu từ đâu: theo paper Search-o1 (arXiv 2501.05366, 2025) — dùng reasoning model sinh chuỗi suy luận dài (QwQ-32B-Preview hoặc tương đương) gắn bộ tìm kiếm nhẹ (BM25 Pyserini trên corpus FineWeb-15M hoặc kho nội bộ): model phát truy vấn <search> ngay giữa suy luận, tài liệu truy xuất đi qua rerank cross-encoder rồi lọc trùng lặp + truncate trước khi bơm ngược vào chuỗi suy luận và tiếp tục; tham số quyết định chất lượng là số chunk giữ lại mỗi lần tìm, độ dài truncate và ngưỡng điểm rerank để bỏ nhiễu; bẫy phổ biến là retrieved noise kéo lệch dây suy luận (model đào sâu chunk vô liên quan) và mỗi lần pause nhân độ trễ theo độ dài câu trả lời — đo số lần <search> trung bình mỗi câu, chạy ablation có/không có bước lọc chunk, và đối chiếu trực tiếp với lưới fact-check cuối dòng của pipeline nhiều vai: xen search giữa suy luận tăng chất lượng thật hay chỉ khiến câu trả lời trông sâu hơn.",
  "IDEA-2026-11-136": // Step-back prompting — lùi 1 bậc hỏi khái niệm tổng quát trước khi tra
    "Nếu dựng thật, bắt đầu từ đâu: không cần repo — thuần prompt engineering theo paper Take a Step Back (Google DeepMind 2023, arXiv 2310.06117): giai đoạn 1 dùng few-shot ánh xạ câu gốc sang câu step-back ở mức trừu tượng cao hơn (hỏi khái niệm thay vì trường hợp cụ thể), giai đoạn 2 truy xuất nguyên lý tổng quát cho câu step-back rồi ghép cả hai mức ngữ cảnh để trả lời câu gốc; tham số quyết định chất lượng là chọn đúng mức lùi khi viết câu step-back — lùi quá xa mất chi tiết đặc thù, lùi quá gần chẳng thêm gì mới so truy vấn trực tiếp; bẫy phổ biến là truy xuất mức tổng quát trượt chi tiết đặc thù (đáp án multi-hop chỉ nằm ở câu gốc) — ghép hai luồng truy xuất (câu gốc + câu step-back) và đo delta so baseline không lùi trên bộ vật lý/hoá học (MMLU) và suy luận thời gian (TimeQA, MuSiQue) để thấy khi nào lùi một bậc thực sự thắng, đối chiếu với vòng rewrite truy vấn 2 lớp đang chạy trong toà soạn.",
  "IDEA-2026-11-137": // SiReRAG — đơn vị truy xuất đa độ phân giải + semantic triple
    "Nếu dựng thật, bắt đầu từ đâu: theo paper SiReRAG — với mỗi chunk, một lượt sinh LLM tạo tri thức ngữ cảnh hoá ở nhiều độ phân giải cùng lúc (câu có ngữ cảnh, cụm từ có ngữ cảnh, bộ ba ngữ nghĩa subject-predicate-object) rồi đánh chỉ mục song song tất cả các độ hạt; câu hỏi tổng hợp trúng đơn vị thô đã collapse, câu chi tiết trúng đơn vị mịn; tham số quyết định chất lượng là tập độ hạt giữ lại và ngưỡng lọc bộ ba trùng hoặc trống; bẫy phổ biến là chi phí sinh LLM nhân theo số độ hạt và bộ ba trống rỗng trên văn bản kỹ thuật — đo tách riêng câu toàn cục và cục bộ trên cùng corpus, đối chiếu với cây tóm tắt một chiều (RAPTOR) để thấy chiều đa độ phân giải mua thêm gì, tham chiếu cho việc mở rộng digest tầng 3 của toà soạn.",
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

console.log(`[c1-135-137] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-135-137] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-135-137] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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

console.log(`[c1-135-137] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
