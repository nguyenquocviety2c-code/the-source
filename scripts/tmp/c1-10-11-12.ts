// DUYỆT CỔNG 1 CHO 3 CHARTER STT 4-6 PHẦN 3 (docs/RAG-BOOK-FINAL-PLAN.md — TB chỉ thị phiên này):
//   - IDEA-2026-12-10 (stt 4, ch0) — trục phân loại kiến trúc RAG 2023–2026: taxonomy mảnh khung sườn
//   - IDEA-2026-12-11 (stt 5, ch0) — bản đồ quyết định RAG vs fine-tune vs long-context vs agentic
//   - IDEA-2026-12-12 (stt 6, ch1) — query decomposition / multi-query: khi nào phân rã thắng
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-10-11-12.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const ALLOW_CONCURRENT = !!process.env.ALLOW_CONCURRENT // nới single-flight khi job khác (vd vòng lặp -17) đang chạy
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-12-10", // stt 4 · ch0 Bản đồ tiến hoá — trục phân loại kiến trúc (mảnh khung sườn)
  "IDEA-2026-12-11", // stt 5 · ch0 Bản đồ tiến hoá — bản đồ quyết định chọn hệ
  "IDEA-2026-12-12", // stt 6 · ch1 Biến đổi truy vấn — query decomposition / multi-query
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-12-10": // stt 4 — taxonomy: trục nào vẽ bản đồ kiến trúc RAG 2023–2026
    "Nếu dựng thật, bắt đầu từ đâu: dựng bài so sánh 3 trục phân loại trên chính kho bài của toà soạn thay vì chỉ diễn giải survey — trục A 'cấu trúc tri thức' (flat index → hierarchical: RAPTOR cây tóm tắt đệ quy, raptor-doc; graph: GraphRAG Leiden cộng đồng, LightRAG, LazyGraphRAG, StructRAG chọn cấu trúc theo loại tác vụ — toàn bộ đã có bài ch4/ch3, mỗi hệ lấy đúng 1 vài số đo gốc của nó làm minh hoạ), trục B 'cơ chế kiểm soát' (reflective: Self-RAG reflection tokens, REFEL; corrective: Corrective RAG CRAG rewrite + web fallback, Self-CRAG; adaptive: Self-Route route rẻ/đắt, adaptive retrieval depth — bài ch6 đã có), trục C 'điểm can thiệp' của survey Gao et al. (arXiv 2312.10997, 12/2023): pre-retrieval (query rewrite, HyDE, step-back — đúng bài ch1), retrieval (hybrid, fusion RRF — ch2), post-retrieval (rerank, giảm hidden context — ch2); đối chiếu thứ hai là survey tổ chức tri thức Fan et al. (arXiv 2405.06211, 2024) phân theo nguồn tri thức nội/ngoại và cách hợp nhất — dùng để kiểm tra trục A không hụt lớp nào; mốc tiến hoá 2020 (Lewis RAL, mà toà soạn đã có bài Tiền sử RAG ch0) → 2023 naive/advanced/modular → 2024-2025 agentic/graph/long-context làm khung thời gian; phát hiện cần chứng minh bằng đếm thật: mỗi trục chia 52 bài đang đăng vào đúng ô — trục A phủ nhất quán nhất bản đồ cấu trúc, trục C phủ đủ cơ chế nhưng không nói được 'khi nào dùng hệ nào', trục B đo được đánh đổi chi phí–chất lượng–độ trễ nhưng bỏ quét cấu trúc dữ liệu → kết luận đề xuất: bản đồ chương 0 dùng trục A làm tọa độ chính, B làm thước đánh đổi, C làm chỉ mục tra cứu theo bước pipeline; bẫy phổ biến: taxonomy trùng lặp (một hệ rơi nhiều ô — xử lý bằng quy tắc ưu tiên ô chiếm theo cơ chế kiểm soát), phân loại theo thương hiệu hệ thay vì thuộc tính (dẫn tới mục lục marketing), sót hệ lai (RAPTOR vừa hierarchical vừa dùng trong GraphRAG); đo: bảng 3 trục × số bài toà soạn phủ mỗi ô, tỷ lệ ô trống, và kiểm tra hồi đáp — bấm 3 hệ mới của 2025 vào khung xem có ô nào tiếp nhận không; kết bài nối sang bài bản đồ quyết định (stt 5 cùng chương) — taxonomy trả lời 'hệ gì tồn tại', bài kế trả lời 'chọn hệ nào'.",
  "IDEA-2026-12-11": // stt 5 — bản đồ quyết định: RAG vs fine-tune vs long-context vs agentic
    "Nếu dựng thật, bắt đầu từ đâu: dựng bản đồ theo TỔNG HỢP TÍN HIỆU (không phải hệ sinh thái nào thắng tuyệt đối) từ 4 paper đo trực tiếp 4 cạnh bản đồ — cạnh fine-tune: Ovadia et al. (arXiv 2312.05934, Microsoft 12/2023) bơm kiến thức mới vào model bằng RAG vs fine-tune trên nhiều loại dữ liệu, RAG thắng nhất quán, fine-tune không khắc phục bản chất lookup và pha loãng kiến thức cũ, kết hợp cả hai vẫn thua RAG một mình → ngưỡng: fine-tune chỉ khi cần THAY ĐỔI HÀNH VI (format, giọng, style, task shape) chứ không phải NẠP TRI THỨC; cạnh long-context: Li et al. (arXiv 2407.16833, DeepMind 2024) Self-Route — câu hỏi ngắn/s straightforward route vào long-context, phức tạp route RAG, tiết kiệm ~39% token mà giữ chất lượng gần RAG, và Xu et al. (arXiv 2409.01666, Nvidia 2024) 'In Defense of RAG' — trên kho ultra-long RAG vẫn thắng long-context thuần ở độ chính xác truy xuất và chi phí → ngưỡng: kho ≤ vài chục tài liệu và câu hỏi cần đọc hụt toàn cục thì long-context đủ, kho lớn hoặc cần truy vết nguồn (bắt buộc của toà soạn — mỗi claim phải có nguồn) thì RAG; cạnh agentic: Self-RAG (arXiv 2310.11511, Asai 2023) model tự quyết định retrieve hay không qua token phản tư, Search-o1 (đã có bài ch6) truy cứu chủ động mid-chain — agentic đáng giá khi câu hỏi multi-hop hoặc kho chứa nhiễu, trả giá bằng chi phí gọi tăng bội và độ trễ; RAFT (arXiv 2403.10131, Berkeley 2024) là điểm GẶP NHAU fine-tune × RAG: fine-tune model HỌC CÁCH dùng retrieval dưới nhiễu distractor, hữu ích khi domain hẹp mạnh nhiễu — đưa vào bài như ô lai của bản đồ; cấu trúc bài: 4 tín hiệu vào (độ phức tạp câu hỏi · chi phí token/lượt · độ tươi tri thức · yêu cầu truy vết nguồn) → cây quyết định 3 nhánh chính + ô lai RAFT, mỗi nhánh ghi NGƯỠNG ĐO ĐƯỢC và hệ quả khi chọn sai (dùng long-context cho kho lớn: chi phí tuyến tính mỗi câu hỏi — nối bài LongRAG/MemORAG ch3 đã có); bẫy phổ biến: so sánh trên mô hình khác thế hệ (độ dài context mới 128K-200K làm các số đo 2023 cũ đi — phải ghi rõ version model khi trích số), đồng nhất fine-tune 'nạp kiến thức' với fine-tune 'định hình hành vi' (nguồn hiểu lầm phổ biến nhất), và coi agentic luôn tốt hơn (chi phí trả trước phải đo bằng lượt gọi thật); đo: dựng bảng tín hiệu × ngưỡng × hệ quả, chạy thử chính quy trình toà soạn trên 2 tình huống giả định (corpus 20 bài domain hẹp vs kho 1.700 nguồn đa lĩnh vực) xem cây quyết định route đúng nhánh nào; kết bài: bản đồ này là trang 'mở sách' của chương 0 — nối ngược bài taxonomy stt 4 (hệ gì có sẵn) và xuôi các chương chi tiết.",
  "IDEA-2026-12-12": // stt 6 — query decomposition / multi-query: khi nào phân rã thắng
    "Nếu dựng thật, bắt đầu từ đâu: dựng bài theo đúng khung 3 lớp biến đổi truy vấn chương 1 đã có (rewrite thuần, HyDE mở rộng giả định, step-back trừu tượng hoá) và thêm lớp thứ tư là PHÂN RÃ — mỏ neo là chuỗi paper multi-hop: Self-Ask (arXiv 2210.03350, Press et al. 2022) model tự phát sinh câu hỏi follow-up rồi tra từng câu, DecomP (arXiv 2210.02406, Khot et al. 2022) phân rã thành subtask phân quyền cho controller (kế hoạch LLM → gán tác tử retrieval/LLM/ký hiệu), Least-to-Most (arXiv 2205.10625, Zhou et al. 2022) giải tuần tự từ dễ đến khó, IRCoT (arXiv 2212.10509, Trivedi et al. 2022) đan xen chuỗi suy luận với retrieval — mỗi bước suy luận sinh truy vấn mới, số này là chuẩn multi-hop trên HotpotQA/2WikiMultiHopQA/MuSiQue và cho thấy phân rã thắng khi câu hỏi có CẦU TRÚC TỔ HỢP (so sánh 2 thực thể, đường bắc cầu A→B→C) chứ không phải khi câu hỏi hạt nhânFact đơn; lớp multi-query + fusion: RAG-Fusion (arXiv 2402.03367, Rakshit & Flauger 2024) sinh nhiều biến thể truy vấn từ 1 câu gốc rồi gom bằng RRF — khác phân rã chỗ: các truy vấn song song thay 1 câu, không có phụ thuộc tuần tự, thích hợp khi từ khoá gốc mỏng hoặc kho dùng vốn từ khác người hỏi — nối trực tiếp bài weighted RRF ch2 và bài hybrid search của toà soạn; ranh giới chọn kỹ thuật: câu hỏi đơn nhịp → truy vấn nguyên vẹn (phân rã chỉ thêm nhiễu + K lượt gọi), nhịp soạn nhịp → rewrite/HyDE đủ, tổng hợp đa thực thể/multi-hop → phân rã hoặc IRCoT, vốn từ lệch → multi-query fusion; chi phí phải quy rõ: phân rã tốn K lượt retrieval + K lượt tổng hợp trung gian + 1 lượt kế hoạch, rủi ro DOỊ NHÁY sai (phân rã lệch ý gốc thì cả chuỗi truy sai — Self-Ask tự kiểm bằng cách giữ câu gốc trong prompt), kho lớn thì K truy vấn × quét phải dùng cache/turbo router (nối bài GPTCache ch6); bẫy phổ biến: đếm tốt hơn trên benchmark multi-hop rồi quét áp cho mọi câu hỏi (số paper tự ghi trượt trên đơn nhịp), gộp nhầm multi-query fusion vào phân rã (song song vs tuần tự — khác hoàn toàn về phụ thuộc), và quên đo độ trễ cuối (p95 tăng gần K lần nếu chạy tuần tự); đo: trên chính kho toà soạn dựng bộ 30 câu hỏi chia 3 loại (đơn nhịp / so sánh 2 nguồn / tổng hợp đa nguồn), chạy 4 phương án (nguyên vẹn · HyDE · multi-query RRF · phân rã Self-Ask) đo precision@6 và lượt gọi LLM + độ trễ p95, chỉ ra điểm hoán chuyển giữa các phương án theo loại câu hỏi — khép lại lớp thứ 4 của chương 1.",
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

console.log(`[c1-10-11-12] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-10-11-12] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-10-11-12] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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
  if (runningNow && runningNow.projectId !== p.id && !ALLOW_CONCURRENT) {
    console.log(`[${code}] chờ job khác đang chạy — lượt sau xử lý tiếp`)
    continue
  }
  if (ALLOW_CONCURRENT && runningNow && runningNow.projectId !== p.id) {
    console.log(`[${code}] ALLOW_CONCURRENT: job khác đang chạy — vẫn POST song song (đã chứng minh an toàn với -11)`)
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

console.log(`[c1-10-11-12] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
