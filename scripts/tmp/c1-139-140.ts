// DUYỆT CỔNG 1 CHO 2 CHARTER ĐẶC BIỆT (TB chỉ thị phiên này — "đổi mới sáng tạo, tránh trùng đề tài trước đó"):
//   - IDEA-2026-11-140 HippoRAG 2 — non-parametric continual learning (ch4, cùng chương với bài HippoRAG 1 đã có)
//   - IDEA-2026-11-139 KAPING/GNN-RAG/SubgraphRAG — GNN subgraph selection vs PPR (ch4)
// Angles thiết kế mới: mỗi bài trỏ arXiv ID đã verify qua arXiv API (2306.04136 / 2405.20139 /
// 2410.20724 / 2502.14802 / 2405.14831), nêu rõ khác biệt với bài toà soạn ĐÃ CÓ để tránh trùng
// (bài HippoRAG 1 "Beyond Vector Search", bài subgraph agentic "Beyond Flat Text Retrieval").
// Rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-139-140.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-140", // HippoRAG 2 — continual learning không tham số (TB nêu trước)
  "IDEA-2026-11-139", // KAPING/GNN-RAG/SubgraphRAG — GNN subgraph selection vs PPR
]

const BUILD_ANGLES: Record<string, string> = {
  // 140 — HippoRAG 2: "From RAG to Memory: Non-Parametric Continual Learning for LLMs"
  // (arXiv 2502.14802, Gutiérrez et al. 2025). Bài HippoRAG 1 của toà soạn ("Beyond Vector
  // Search") đã kể analog hippocampus + multi-step query → bài này CẤM lặp analog đó; trục
  // đổi mới = câu chuyện "suy giảm ngoài ý muốn" của KG-RAG trên nhiệm vụ factual + cơ chế vá
  // (deep passage integration + LLM online trong vòng PPR) + đánh đổi phải bỏ gì.
  "IDEA-2026-11-140":
    "Nếu dựng thật, bắt đầu từ cặp paper gốc đã verify: HippoRAG (arXiv 2405.14831, 2024) — OpenIE dựng đồ thị synonym offline, truy vấn bằng Personalized PageRank gần như không gọi LLM lúc truy xuất; HippoRAG 2 (arXiv 2502.14802, 'From RAG to Memory: Non-Parametric Continual Learning for LLMs', 2025) — thừa nhận bản 1 có 'suy giảm ngoài ý muốn': KG-RAG mạnh sense-making và associative nhưng MẤT điểm nhiệm vụ factual so với RAG vector thường, nên bản 2 vá bằng hai cơ chế: gắn passage sâu hơn vào vòng PageRank và đưa LLM vào trực tuyến (tách câu truy vấn, chấm lại ứng viên) bên trong vòng truy xuất — chính là chỗ 'gắn chặt truy xuất PageRank với khả năng hiểu của model'. Bài HippoRAG cũ của toà soạn ('Beyond Vector Search: How Hippocampal Memory Indexing Enhances Multi-Step Query Processing') đã kể analog hippocampus và multi-step query — bài này KHÔNG lặp lại analog đó, trục riêng là 'trí nhớ liên tục không tham số': thêm corpus mới chỉ là thêm node/cạnh vào đồ thị, không retrain, không fine-tune — đối lập 'parametric continual learning' (fine-tune/LoRA) vốn tốn và hay quên catastrophic forgetting. Cái PHẢI BỎ để đổi lấy: bản 1 truy xuất gần như không tốn LLM, bản 2 gọi LLM nhiều lượt mỗi truy vấn → chi phí $ và độ trễ tăng, chất lượng phụ thuộc model runtime, và tính 'đồ thị dựng một lần' giảm. Tham số quyết định chất lượng: ngân sách lượt LLM đặt vào vòng truy xuất. Bẫy phổ biến: hoà trộn 'continual learning' với 'cập nhật index' (vector store cũng thêm tài liệu mới được — nhưng không 'hiểu' liên kết mới), và chỉ đo sense-making mà quên factual (chính lỗi bản 1). Đo: 3 khối trí nhớ theo benchmark paper (factual / sense-making / associative), điểm trước/sau khi thêm corpus mới KHÔNG retrain (đo 'không quên'), và chi phí $ mỗi truy vấn so với RAG vector thường — mọi số liệu lấy từ paper, kèm tên nghiên cứu và cách triển khai khi nguồn đủ thông tin.",

  // 139 — KAPING (2306.04136) / GNN-RAG (2405.20139) / SubgraphRAG (2410.20724
  // "Simple Is Effective"). Trục đổi mới: 3 thế hệ "chọn vùng tìm trên đồ thị" khác
  // Personalized PageRank của HippoRAG — bài subgraph agentic cũ ("Beyond Flat Text
  // Retrieval") là tổng quan agentic → bài này đi cơ chế chọn + kinh tế chi phí GNN.
  "IDEA-2026-11-139":
    "Nếu dựng thật, bắt đầu từ ba hệ ba thế hệ đã verify: KAPING (arXiv 2306.04136, Baek et al. 2023) — đưa KG triples và câu hỏi vào cùng không gian embedding rồi chọn top-triples bằng tương đồng, không cần train gì nhưng mỏ đòn là 'alignment gap' giữa ngôn ngữ tự nhiên và quan hệ KG; GNN-RAG (arXiv 2405.20139, Mavromatis & Karypis 2024) — GNN học chấm điểm node trên đồ thị tri thức thật (train trên cặp hỏi-đáp) rồi LLM trích đường đi từ vùng điểm cao — mạnh cấu trúc nhưng phải train lại GNN khi kho tri thức đổi, không 'continual' được như embedding; SubgraphRAG (arXiv 2410.20724, 'Simple Is Effective: The Roles of Graphs and LLMs in KG-Based RAG', 2024) — pipeline giản dị: lọc triple thô + LLM rerank từng ứng viên, chống xu hướng phức tạp hoá, chứng minh simple đạt cạnh tranh. Khác trục với Personalized PageRank của HippoRAG (toà soạn đã có bài HippoRAG): PPR là 'khuếch tán không cần học' lan truyền ưu tiên theo câu hỏi trên đồ thị có sẵn, còn ba hệ này học (GNN) hoặc chấm trực tiếp từng ứng viên (embedding/rerank); bài subgraph agentic cũ của toà soạn ('Beyond Flat Text Retrieval') là tổng quan agentic framework — bài này KHÔNG lặp khung đó, đi sâu cơ chế chọn vùng tìm và kinh tế của nó. Tham số quyết định chất lượng: độ rộng vùng chọn (số node/triple nạp vào prompt) trước khi LLM cháy context, và chi phí giữ kiến thức tươi — KAPING/SubgraphRAG chỉ re-embed khi đồ thị đổi, GNN-RAG phải retrain. Bẫy phổ biến: chọn vùng theo tương đồng bề mặt khiến câu multi-hop phải tự mò cấu trúc qua nhiều lượt, và benchmark 1-hop đánh giá 1-hop (khen hệ chỉ giỏi đường ngắn). Đo: điểm theo 3 độ sâu (1-hop, 2-hop, multi-hop), chi phí $ mỗi truy vấn từng hệ, và thời gian để một corpus mới sẵn sàng truy vấn (re-embed vs retrain) — mọi số liệu lấy từ paper, kèm tên nghiên cứu và cách triển khai khi nguồn đủ thông tin.",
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

console.log(`[c1-139-140] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-139-140] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-139-140] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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

console.log(`[c1-139-140] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
