// BƯỚC TIẾN 8 CHARTER HỆ C1 → CỔNG 2 (chờ TB duyệt) — chạy ĐỒNG BỘ trong mỗi lần
// gọi (tối đa ~9 phút/lượt vì môi trường giết tiến trình nền khi bash call kết thúc).
// Trạng thái lấy từ DB (idempotent): gọi nhiều lần cho đến khi in "ALL DONE".
//   - project pending_gate1 → PUT settings angle + POST /api/gates (gate 1 approve)
//   - chưa có bài pending_gate2 → POST /api/pipeline {research, projectId} (fetch giới hạn 8.5')
//     · job research đang chạy phía server → chỉ poll chờ (không POST đè)
//     · job đã đóng mà bài chưa packaged → POST lại (step machine tự tiếp nối (↷))
//   - đã có bài pending_gate2 → bỏ qua (XONG — KHÔNG duyệt Cổng 2)
// Chạy: (unset DATABASE_URL; bun scripts/tmp/c1-step.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // 1 POST/lượt — SINGLE-FLIGHT tránh bão 429
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000 // sau job fail 429 → nghỉ 4' trước khi POST lại
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-126",
  "IDEA-2026-11-127",
  "IDEA-2026-11-128",
  "IDEA-2026-11-129",
  "IDEA-2026-11-130",
  "IDEA-2026-11-131",
  "IDEA-2026-11-132",
  "IDEA-2026-11-147",
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-126":
    "Nếu dựng thật, bắt đầu từ đâu: dùng repo chuẩn microsoft/graphrag, chạy indexing trên tập con nhỏ trước khi phóng toàn kho; tham số quyết định chất lượng là ngưỡng trích xuất thực thể, số vòng gom cộng đồng Leiden và số tầng tóm tắt; bẫy phổ biến là chi phí LLM tổng kết cộng đồng tăng nhanh theo corpus — ước lượng chi phí indexing trước khi chạy.",
  "IDEA-2026-11-127":
    "Nếu dựng thật, bắt đầu từ đâu: bắt đầu từ repo HKUDS/LightRAG với chế độ truy vấn hybrid (local+global); tham số quyết định chất lượng là số tầng trích xuất thực thể và ngưỡng gom thực thể trùng tên; bẫy phổ biến là chi phí indexing tưởng rẻ nhưng vẫn tăng theo số cạnh đồ thị — bật cache embedding khi ingest lại.",
  "IDEA-2026-11-128":
    "Nếu dựng thật, bắt đầu từ đâu: chưa có repo đầy đủ của Microsoft — dựng theo tư tưởng fake-data index (NLP rẻ) cộng tổng kết lười lúc truy vấn; tham số quyết định chất lượng là số node match khởi đầu và ngưỡng chọn cộng đồng khi truy vấn; bẫy phổ biến là so nó với GraphRAG đầy đủ về độ sâu câu trả lời — nhánh này tối ưu CHI PHÍ, không phải độ sâu.",
  "IDEA-2026-11-129":
    "Nếu dựng thật, bắt đầu từ đâu: dùng RAGatouille (bọc ColBERTv2/PLAID) thay vì tự dựng; tham số quyết định chất lượng là chọn checkpoint msmarco hay tự train, và số candidate lấy vào trước khi re-rank; bẫy phổ biến là bộ nhớ RAM lớn của index multi-vector — đo dung lượng kho trước khi cam kết hạ tầng.",
  "IDEA-2026-11-130":
    "Nếu dựng thật, bắt đầu từ đâu: cần model embedding context dài (jina-embeddings-v3 hoặc tương đương) rồi mới áp late chunking; tham số quyết định chất lượng là ranh giới chunk (câu/đoạn) và cách pool biểu diễn xuyên chunk; bẫy phổ biến là làm ngược trật tự — phải nhúng TOÀN tài liệu trước rồi mới cắt, không phải cắt trước nhúng sau.",
  "IDEA-2026-11-131":
    "Nếu dựng thật, bắt đầu từ đâu: chọn theo độ phức tạp — Mem0 tích hợp nhanh nhất, Letta (MemGPT) khi cần trang bộ nhớ tự quản, Zep/Graphiti khi cần mốc thời gian tri thức; tham số quyết định chất lượng là ngưỡng gom ký ức và tầng recall (page in/out); bẫy phổ biến là coi memory thay thế hoàn toàn context engineering — hai tầng bổ sung nhau.",
  "IDEA-2026-11-132":
    "Nếu dựng thật, bắt đầu từ đâu: tự dựng router nhỏ gọn theo protocol Self-Route — phân loại từng query giữa RAG và long-context; tham số quyết định chất lượng là ngưỡng tin cậy router và context window thực của model; bẫy phổ biến là route sai chiều làm mất lời hứa chi phí — theo dõi tỷ lệ route và chi phí token theo từng truy vấn.",
  "IDEA-2026-11-147":
    "Nếu dựng thật, bắt đầu từ đâu: cài ragas chạy batch eval cùng một LLM judge rẻ; tham số quyết định chất lượng là chọn judge model và bộ metric (faithfulness, answer relevancy, context precision/recall) khớp mục tiêu đo; bẫy phổ biến là điểm số lệ thuộc judge model — chéo kiểm với hai judge khác nhau trước khi kết luận.",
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

console.log(`[c1-step] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
let doneCount = 0
let postCount = 0

// SINGLE-FLIGHT toàn cục: còn bất kỳ job research nào đang chạy thì KHÔNG POST thêm
// (nhiều job song song cùng đập rate-limit → bão 429 tự gây ra — bài học 30/11).
const anyRunningResearch = await db.job.findFirst({
  where: { jobType: "research", status: "running" },
  select: { id: true, projectId: true, createdAt: true },
})
if (anyRunningResearch) {
  const rp = await db.project.findUnique({ where: { id: anyRunningResearch.projectId ?? "" }, select: { code: true } })
  const runStep = await db.jobStep.findFirst({ where: { jobId: anyRunningResearch.id, status: "running" }, select: { name: true } })
  console.log(`[c1-step] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-step] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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
  // FIX 01/12: TB duyệt tay qua UI → bài rời pending_gate2 (approved/scheduled/published)
  // hoặc bị gạt (rejected). KHÔNG được POST research tạo bài trùng — đề tài coi như xong.
  const pastGate2 = arts.find((a) => ["approved", "scheduled", "published", "rejected"].includes(a.status))
  if (pastGate2) {
    console.log(`[${code}] ✓ XONG (TB đã xử lý tại Cổng 2 — ${pastGate2.status}) — ${pastGate2.wordCount ?? "?"} từ — ${pastGate2.title.slice(0, 70)}`)
    doneCount++
    continue
  }

  // 1) duyệt Cổng 1 nếu chưa
  if (p.status === "pending_gate1") {
    const put = await api(`/api/projects/${p.id}/settings`, "PUT", { angles: [BUILD_ANGLES[code]] })
    console.log(`[${code}] settings angle → ${put.ok ? "OK" : `LỖI ${put.status}: ${put.text}`}`)
    const gate = await api("/api/gates", "POST", { gate: 1, entityId: p.id, decision: "approve" })
    console.log(`[${code}] ${gate.ok ? "CỔNG 1 ĐÃ DUYỆT → ACTIVE" : `✗ duyệt Cổng 1 LỖI ${gate.status}: ${gate.text}`}`)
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

  // job đóng nhưng bài chưa packaged → POST tiếp nối (step done bị skip ↷),
  // với điều kiện: hết single-flight (TƯỚI — xét lại tại đây) + hết cooldown sau job fail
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
  console.log(`[${code}] POST /api/pipeline research…`)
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

console.log(`[c1-step] lượt này: ${doneCount}/8 xong · còn ${8 - doneCount} đề tài`)
if (doneCount >= 8) console.log("ALL DONE — 8/8 đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2")
await db.$disconnect()
