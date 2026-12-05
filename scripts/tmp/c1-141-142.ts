// DUYỆT CỔNG 1 CHO 2 CHARTER (TB chỉ thị phiên này):
//   - IDEA-2026-11-141 Dense X Retrieval — mệnh đề làm đơn vị truy xuất (ch3)
//   - IDEA-2026-11-142 DSPy compile — tối ưu toàn pipeline theo metric (ch8)
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-141-142.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-141", // Dense X Retrieval — ch3 đơn vị retrieval & nhúng ngữ cảnh
  "IDEA-2026-11-142", // DSPy compile — ch8 đo lường RAG, mảnh cuối: từ đo sang tối ưu
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-141": // Dense X — mệnh đề (proposition) làm đơn vị truy xuất
    "Nếu dựng thật, bắt đầu từ đâu: theo paper Dense X Retrieval (arXiv 2312.06648, Chen et al. 2023) — dụng cụ cốt lõi là 'propositionizer': model phụ (paper dùng Flan-T5 finetune trên dữ liệu mệnh đề nhân tạo) tách từng tài liệu thành mệnh đề nguyên tử — mỗi mệnh đề là một factoid tự chứa, diễn đạt trọn vẹn bằng ngôn ngữ tự nhiên (có lại chủ ngữ/bối cảnh chứ không phải mảnh lửng); kho index theo mệnh đề rồi embed như đơn vị dày đặc; phát hiện chính của paper: granularity mảnh (mệnh đề) thắng passage ở cả truy xuất lẫn QA downstream trong cùng budget context, và model nhúng huấn luyện theo cặp câu-câu là suboptimal cho mệnh đề nên phải finetune propositionizer riêng (thư mục FactoidWiki 3.4 triệu mệnh đề); phần biên giới — vì sao cắt mệnh đề khó hơn cắt câu: câu có ranh giới cứng có sẵn (dấu chấm, chữ hoa), mệnh đề thì model phải TỰ ĐOÁN ranh giới suy luận: các mệnh đề liền kề thường chia sẻ chủ ngữ và bối cảnh nên cắt sai chỗ là đứt ngữ nghĩa, và tính 'tự chứa' đòi bơm lại chủ ngữ khiến cùng 1 câu sinh ra nhiều mệnh đề phình dung lượng; tham số quyết định chất lượng là độ tự chứa của mệnh đề so độ mảnh, và số mệnh đề mỗi chunk khi gom lại cho rerank; bẫy phổ biến: chi phí propositionize toàn kho (chạy LLM trên mọi tài liệu lúc index — tiền trả trước một lần, khác mọi lượt truy vấn), mệnh đề mất ngữ cảnh xung quanh khi câu hỏi cần bối cảnh đoạn văn (paper ghi rõ trade-off này), và lỗi cắt mệnh đề lan truyền thành sai truy xuất; hướng multi-hop kế thừa (PropRAG, arXiv 2504.18070, 2025) beam search trên đường mệnh đề — nối với bài SiReRAG đã có của toà soạn; đo: precision@k theo 3 granularity (nguyên tài liệu / chunk / mệnh đề) trên chính kho toà soạn đang tra theo nguồn + digest, và giờ chạy propositionize cho từng 100 tài liệu — rồi đặt câu kết 'mảnh thứ ba của tam giác đơn vị truy xuất' vào đúng chỗ chương 3.",
  "IDEA-2026-11-142": // DSPy compile — từ đo lường sang tối ưu hoá pipeline
    "Nếu dựng thật, bắt đầu từ đâu: hai paper gốc — DSPy (arXiv 2310.03714, Khattab et al. 2023): pipeline khai báo bằng Signatures (input→output, không viết prompt tay) rồi bộ 'teleprompter' COMPILE: BootstrapFewShot chạy pipeline trên training set, lọc trace đạt điểm theo metric → dùng làm few-shot demo cho chính module đó (tự sinh dữ liệu huấn luyện từ pipeline), thay vì prompt tay từng mảnh; MIPRO (arXiv 2406.11695, Opsahl-Ong et al. 2024) nâng lên tối ưu đồng thời instruction + demo của MỌI module bằng surrogate model + tối ưu Bayes trên mini-batch — credit assignment theo metric cuối pipeline, không cần nhãn module riêng, không gradient; khác tối ưu rời rạc chỗ: chỉnh prompt tay từng mảnh là tối ưu cục bộ không thấy tổng thể (prompt tốt riêng lẻ có thể xấu khi ghép), compile tối ưu hàm mục tiêu cuối trên toàn chuỗi module và có thể đo chéo từng candidate; câu hỏi 'golden set 80 câu của toà soạn đã đủ compile chưa' — trả lời trung thực theo bối cảnh paper: DSPy bootstrap thường dùng vài trăm ví dụ, 80 câu (50 có qrels) là CẬN DƯỚI: đủ BootstrapFewShot chọn demo (chỉ cần ít trace tốt), mỏng cho MIPRO vì phương sai đánh giá trên 50 câu có thể nuốt chênh lệch 2-5% giữa candidate — hướng xử lý là K-fold xoay vòng trên cùng tập nhỏ hoặc mở golden set lên ~150-200 câu; tham số quyết định là metric compile (relevance@6 của toà soạn — lưu ý metric nào thì pipeline nghiêng về đó, đo gì được tối ưu đó), số demo mỗi module, ngưỡng điểm giữ trace bootstrap; bẫy phổ biến: overfit golden set nhỏ (phải chừa hold-out tách xuyên), demo bootstrap củng cố lỗi của chính pipeline (trace xấu được chọn do metric ồn), chi phí compile (vài trăm lượt gọi LLM — với ngân sách 40 lượt/dự án hiện nay thì phải chạy compile ở tầng đề tài MỚI hoặc dùng metric rẻ 0-LLM); đo: delta relevance@6 trước/sau compile trên hold-out tách khỏi golden set, số lượt gọi bỏ ra, và đối chiếu với quy trình hiện tại của toà soạn — 4 khuyến nghị kiến trúc 04/12 chính là bước tiền-compile (thu thập số đo thật đã), charter này nối đo lường với tối ưu hoàn thiện mảnh cuối chương 8.",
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

console.log(`[c1-141-142] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-141-142] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-141-142] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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

console.log(`[c1-141-142] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
