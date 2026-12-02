// BƯỚC TIẾN 3 CHARTER "HỆ PHỤ" CÒN THIẾU → CỔNG 2 (chờ TB duyệt) — chạy ĐỒNG BỘ trong mỗi lần
// gọi (tối đa ~9 phút/lượt vì môi trường giới tiến trình nền khi bash call kết thúc).
// 03/12 (phiên tiếp) — TB chỉ thị: "Tiếp tục triển khai thêm 3 hệ phụ nữa, nhưng phải rà soát
// lại để tránh trùng lặp với các hệ phụ đã có bài trong sách và cổng 2 chưa duyệt" → đã rà
// 32 bài EN đã gán chương trong sách + 7 bài đang chờ Cổng 2: chọn 3 hệ KHÔNG trùng lặp,
// đúng thứ tự ưu tiên lộ trình hoàn thiện sách (mục E: DRAGIN → Speculative RAG → StructRAG):
//   - IDEA-2026-11-133 DRAGIN (ch6) — real-time information needs (entropy attention)
//   - IDEA-2026-11-134 Speculative RAG + ITER-RETGEN (ch5) — nháp-kiểm-chứng + vòng lặp
//   - IDEA-2026-11-138 StructRAG (ch6) — router cấu trúc theo loại câu hỏi
// Đợt trước (03/12 sáng) đã XONG: Contextual Retrieval, RAFT, MemoRAG/LongRAG — 7 bài
// đang chờ TB tại Cổng 2; 8 hệ trọng tâm đã publish toàn bộ.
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
  "IDEA-2026-11-133", // DRAGIN — ch6 Router, retrieve chủ động & Agentic RAG
  "IDEA-2026-11-134", // Speculative RAG + ITER-RETGEN — ch5 Tự phản tư & sửa lỗi retrieval
  "IDEA-2026-11-138", // StructRAG — ch6 Router, retrieve chủ động & Agentic RAG
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-133": // DRAGIN — khác FLARE: entropy attention thay vì token confidence
    "Nếu dựng thật, bắt đầu từ đâu: theo paper DRAGIN (Tsinghua 2024, arXiv 2403.10081) — theo dõi entropy attention của token đang sinh: entropy vọt ngưỡng nghĩa là model đang thiếu thông tin, dừng sinh, chọn các token có attention cao nhất gần đây dựng thành truy vấn, retrieve rồi tiếp tục; tham số quyết định chất lượng là ngưỡng entropy chốt điểm dừng và số token ngữ cảnh giữ lại khi dựng truy vấn; bẫy phổ biến là truy vấn dựng nửa vời từ hội thoại dài và sinh dừng liên tục khiến trễ tăng theo độ dài câu trả lời — đo số lần retrieve trung bình mỗi câu và so trực tiếp với FLARE (đo confidence từng token) trên cùng bộ multi-hop để thấy trục 'khi nào cần' khác 'mức tự tin' ra sao.",
  "IDEA-2026-11-134": // Speculative RAG (draft-verify) + ITER-RETGEN (vòng lặp)
    "Nếu dựng thật, bắt đầu từ đâu: theo paper Speculative RAG (2024, arXiv 2405.05959) — chia tài liệu truy xuất thành các cụm nhỏ theo embedding, drafter là model nhỏ sinh nháp song song từng cụm, verifier là model lớn chấm và chọn nháp tốt nhất thay vì viết trực tiếp; ITER-RETGEN (2023, arXiv 2305.14894) lặp vòng retrieve → sinh → dùng chính câu trả lời sinh ra làm truy vấn lượt sau; tham số quyết định chất lượng là số cụm nháp gửi verifier và số vòng lặp ITER trước khi dừng; bẫy phổ biến là chi phí verifier nhân theo số nháp và vòng lặp khuếch đại sai lệch khi câu sinh lượt đầu đã lạc — đo chất lượng theo từng vòng để tìm điểm gom thay vì chạy tối đa K vòng mặc định.",
  "IDEA-2026-11-138": // StructRAG — router chọn cấu trúc hoá (bảng/đồ thị/cây/danh mục)
    "Nếu dựng thật, bắt đầu từ đâu: theo paper StructRAG (Alibaba 2024, arXiv 2410.08815) — router đọc câu hỏi và tài liệu rồi chọn cấu trúc hoá phù hợp nhất (bảng, đồ thị, cây, danh mục), trích tài liệu thành cấu trúc đó rồi trả lời bằng suy luận trên cấu trúc thay vì đọc văn bản phẳng; tham số quyết định chất lượng là độ chính xác chọn đúng loại cấu trúc của router và độ trung thực khi trích xuất tài liệu thành cấu trúc; bẫy phổ biến là trích sai một dòng đã làm câu trả lời lệch cả bài (lỗi lan truyền trên cấu trúc) và chi phí trích cấu trúc cho kho lớn — đo độ chính xác chọn cấu trúc trên bộ câu hỏi gắn nhãn loại truy vấn trước khi dựng phần trích xuất.",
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

console.log(
  `[c1-step] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`
)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
