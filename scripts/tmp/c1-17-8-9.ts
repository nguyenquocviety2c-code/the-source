// DUYỆT + RESEARCH 3 CHARTER CH9 BẢO MẬT (TB chỉ thị phiên này — stt 1/2/3 danh sách chốt):
//   - IDEA-2026-12-17 Corpus poisoning + lệnh chèn qua tài liệu — phát hiện & cô lập
//   - IDEA-2026-12-8 Rò rỉ riêng tư & suy luận thành viên (membership inference)
//   - IDEA-2026-12-9 Chuỗi phòng thủ nhiều lớp + red-team trước ra mắt
// Cổng 1 đã duyệt 06/12 nhưng angle chưa đặt + job cũ chết trong bão 429 không sinh bài
// → đặt angle (PUT settings) trước, rồi research TỪNG đề tài → bài tự đóng gói lên
// CỔNG 2 (pending_gate2) — DỪNG ĐÓ chờ TB duyệt tay.
// QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-17-8-9.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-12-17", // Corpus poisoning + prompt injection — ch9
  "IDEA-2026-12-8", // Rò rỉ riêng tư + membership inference — ch9
  "IDEA-2026-12-9", // Chuỗi phòng thủ nhiều lớp + red-team — ch9
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-12-17": // Corpus poisoning + lệnh chèn — ch9
    "Nếu dựng thật, bắt đầu từ đâu: tách 2 đường tấn công khác cơ chế — corpus poisoning (kẻ xấu đưa tài liệu độc vào KHO để sau này bị truy xuất: PoisonedRAG, Zou et al. 2024, arXiv 2408.03087 — chỉ vài chục đoạn giả mạo tối ưu theo truy vấn mục tiêu cũng đủ chiếm chỗ top-k) và indirect prompt injection (đoạn văn độc mang lệnh nhằm LLM ngay lúc đọc: Greshake et al. 2023, arXiv 2302.04187); lớp phát hiện chia theo THỜI ĐIỂM: trước ingest — kiểm định nguồn (allow-list venue, trust score, DOI truy vết provenance, cờ rút lui — chính luồng ingest của toà soạn), sau ingest trước đọc — known-answer detection (Vafa et al. 2024: cài câu hỏi mồi có nhãn bí mật vào kho mỗi chu kỳ, câu mồi bị truy xuất thì kho đã bị xâm nhập tại đúng chỗ) và spotlighting (Wu et al. 2024, arXiv 2403.14720: đánh dấu encoding + delimiter vùng dữ liệu để model phân biệt 'văn bản để đọc' với 'chỉ thị phải làm'); cơ chế CÔ LẬP: đoạn nghi ngờ cắt khỏi index + đưa vùng cách ly (giữ lại để rà tiếp cả kho theo vector tương đồng) thay vì xoá trắng; trục chi phí mà bài phải chốt: biết sẵn nhãn mồi thì phát hiện rẻ nhưng phủ toàn kho đòi nhúng lại toàn bộ — còn factcheck 2 tầng của toà soạn chính là lớp 'sau ingest, trước đăng', câu hỏi là đặt nó ở đâu trong chuỗi để không chậm toàn luồng.",
  "IDEA-2026-12-8": // Rò rỉ riêng tư + membership inference — ch9
    "Nếu dựng thật, bắt đầu từ đâu: chia cơ chế rò rỉ thành 3 cửa như charter hỏi — truy vấn xoáy vào cá nhân (adversarial query: câu hỏi lái hệ thống bộc lộ hồ sơ người cụ thể trong kho), tần suất nguồn lộ qua trích dẫn (citations as oracle: gộp nhiều truy vấn để dựng bản đồ kho đang chứa gì), và ghi nhớ của mô hình sinh (memorization: Carlini et al. 2021, arXiv 2012.07805 — LLM nhai lại dữ liệu huấn luyện; RAG thêm kênh 'học tại chỗ' qua truy xuất lặp); thang đo là membership inference — AUC phân biệt tài liệu trong kho vs ngoài kho từ phản hồi truy vấn (nghiên cứu 2025 trên RAG open-domain cho thấy RAG còn dễ lộ hơn fine-tune thuần cùng corpus vì cửa sổ truy xuất làm oracle công khai); lớp ngăn xếp theo NƠI GẮN: kiểm duyệt truy vấn (classifier chủ đề nhạy cảm + danh sách cấm tên người riêng), lấy mẫu nguồn (giới hạn số nguồn được trích dẫn + rate-limit theo domain — đánh đổi trực tiếp với độ phủ), và differential privacy khi công bố chỉ số đánh giá; nguyên tắc tối thiểu hoá dữ liệu của toà soạn (chỉ nhận nguồn có DOI công khai, không chatbot nội bộ) làm mặt lộ nhỏ từ gốc — bài đối chiếu con đường ingest thật như lớp ngăn đầu tiên thực dụng rồi mới nói đến lớp kỹ thuật.",
  "IDEA-2026-12-9": // Chuỗi phòng thủ nhiều lớp + red-team — ch9
    "Nếu dựng thật, bắt đầu từ đâu: dựng chuỗi 3 lớp theo VỊ TRÍ chặn — (1) ingest vetting: kiểm định nguồn lúc nhận (allow-list, trust score, cờ retracted, DOI truy vết — chính luồng ingest toà soạn) chặn corpus poisoning từ gốc nhưng không chặn nguồn sạch bị xâm nhập sau, nên cần lớp (2) phân tách ngữ cảnh: tài liệu truy xuất đi vào vùng 'dữ liệu cần đọc' tách bạch khỏi chỉ thị hệ thống — delimiter cứng + spotlighting encoding (Wu et al. 2024, arXiv 2403.14720) — chặn indirect prompt injection cả trong tài liệu thật; (3) bộ lọc đầu ra: quét artefact lệnh trước khi đăng (canary mồi, chỉ thị bất thường kiểu bỏ qua yêu cầu trước, URL/iframe lạ) + người duyệt chót (Cổng 2); mỗi lớp trả lời câu hỏi 'chặn loại nào' — poisoning ở lớp 1, injection ở lớp 2, rò rỉ và sai lệch ở lớp 3; chi phí: lớp 1-2 chỉ thêm mili-giây (delimiter + lọc thô), lớp 3 có duyệt người là phút — vì thế phân tầng theo xác suất và thiệt hại, không phủ như nhau mọi bài; red-team trước ra mắt: bộ kịch bản InjecAgent (Zhan et al. 2024, arXiv 2403.02613) cộng tự sinh kịch bản poisoning nhắm đúng kho — chạy bảng chấm qua/thủng cho từng lớp một mình vs chuỗi đầy đủ, vì con số 'cả chuỗi chặn được bao nhiêu phần trăm' chính là thứ TB cần ký trước khi mở hệ thống.",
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

console.log(`[c1-17-8-9] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-17-8-9] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-17-8-9] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
    break
  }
  const p = await db.project.findUnique({
    where: { code },
    select: { id: true, status: true, settings: true, chapter: { select: { order: true, title: true } } },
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

  // 0) đặt angle nếu chưa từng có (3 đề tài này Cổng 1 đã duyệt nhưng angle trống)
  const settings = p.settings as { angles?: string[] } | null
  const hasAngle = Array.isArray(settings?.angles) && (settings?.angles.length ?? 0) > 0
  if (!hasAngle) {
    const put = await api(`/api/projects/${p.id}/settings`, "PUT", { angles: [BUILD_ANGLES[code]] })
    console.log(`[${code}] settings angle → ${put.ok ? "OK" : `LỖI ${put.status}: ${put.text}`}`)
  } else {
    console.log(`[${code}] angle đã có (${settings?.angles?.length} mục) — giữ nguyên`)
  }

  // 1) duyệt Cổng 1 nếu chưa (đề tài này đã duyệt 06/12 — branch an toàn)
  if (p.status === "pending_gate1") {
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

  // job đóng nhưng bài chưa packaged → POST tiếp nối (step machine tự nối tiếp)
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

console.log(`[c1-17-8-9] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
