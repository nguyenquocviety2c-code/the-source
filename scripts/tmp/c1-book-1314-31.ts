// DUYỆT CỔNG 1 CHO 3 CHARTER SÁCH (TB chỉ thị phiên này — stt 7/8/9 danh sách chốt):
//   - IDEA-2026-12-13 So sánh 5 chiến lược phân đoạn (ch3 Đơn vị retrieval & nhúng ngữ cảnh)
//   - IDEA-2026-12-14 Hiệu chuẩn độ tin cậy + selective abstention (ch5 Tự phản tư)
//   - IDEA-2026-11-31 Rerank + hybrid + LLM-generated docs → giảm ảo giác (ch5)
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-book-1314-31.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-12-13", // So sánh 5 chiến lược phân đoạn — ch3
  "IDEA-2026-12-14", // Hiệu chuẩn độ tin cậy + abstention — ch5
  "IDEA-2026-11-31", // Rerank + hybrid + LLM-gen docs giảm ảo giác — ch5
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-12-13": // Bài TỔNG HỢP ĐỐI CHIẾU 5 chiến lược chunking — mảnh chương 3 còn thiếu
    "Nếu dựng thật, bắt đầu từ đâu: nguyên tắc neo là 'đơn vị truy vấn phải khớp đơn vị trả lời' — rồi đối chiếu 5 chiến lược theo đúng trục này: fixed-window (cắt cứng k token + overlap: rẻ và không cần model, nhưng câu nằm bắt qua 2 chunk thì embedding mỗi mảnh mất nghĩa — sai số biên giới cơ học, overlap chỉ gỡ được một phần và làm tăng kho trùng lặp), semantic (cắt ở điểm dao độ tương đồng embedding giữa câu kề nhau: đúng chỗ ngắt ý nhưng phải embed từng câu và gãy trên văn bản lặp khuôn mẫu), recursive (bám heading/Markdown của LangChain: thắng trên tài liệu kỹ thuật có cấu trúc, nhưng heading không phản ánh chủ đề thì chunk sai hướng), late chunking (Jina 2024, arXiv 2409.04701: cho model long-context đọc TOÀN văn trước rồi pool vector theo chunk — không mất ngữ cảnh biên nhưng bị bó cửa sổ model và không thêm neo mới cho khớp truy vấn), contextual retrieval (Anthropic 2024: prepend mô tả LLM mỗi chunk, giảm retrieval failure 49-67% — toà soạn đã có bài riêng ch3, chỉ dẫn số không viết lại); trục quyết định là KHỚP LOẠI TÀI LIỆU: tra cứu liên tham chiếu → contextual, kỹ thuật có heading → recursive, học thuật thuần văn xuôi dài → late chunking, văn bản ngắn nhiều mảng → semantic, log/kho cực lớn cần rẻ → fixed; phép đo đáng tin nhất: cắt 1 tài liệu thật của toà soạn bằng cả 5 chiến lược, đếm tỷ lệ câu bị cắt ngang biên và đo recall@k riêng cho nhóm câu hỏi 'đáp án nằm bắt qua 2 chunk' so với nhóm câu hỏi nằm trọn 1 chunk — chênh lệch giữa 2 nhóm chính là 'sai số biên giới tấn công khác nhau theo chiến lược' mà charter hỏi.",
  "IDEA-2026-12-14": // Hiệu chuẩn confidence + selective abstention — ch5
    "Nếu dựng thật, bắt đầu từ đâu: xếp 3 cơ chế hiệu chuẩn theo chi phí tăng dần — verbalized confidence (Tian et al. 'Just Ask for Calibration', arXiv 2305.14975: hỏi model tự xách % tin cậy bằng lời — model overconfident, cần hiệu chỉnh lại bằng vài cặp câu mẫu có nhãn), entropy token (Kadavath et al. 2022 'Language Models (Mostly) Know What They Know', arXiv 2207.05221: độ loạn softmax của token đầu tiên tiên đoán đúng/sai câu trả lời), semantic entropy (Farquhar et al. 2024 đăng Nature: sinh câu trả lời nhiều lần, gom theo cụm NGHĨA rồi đo entropy giữa cụm — entropy cao báo ảo giác); tham số quyết định là NGƯỠNG từ chối trả lời đặt ở đâu trên đường risk-coverage: đặt cao thì lười (bỏ sót câu trả lời đúng — false abstention), đặt thấp thì ảo giác — abstention KHÔNG giảm tổng lỗi mà TÁI PHÂN BỐ lỗi từ ảo giác sang bỏ trả lời, đo bằng accuracy@coverage vẽ đường đánh đổi; vì điểm đến từ 2 thế giới (rerank score của retrieval và confidence của sinh văn bản) nên bắt buộc chuẩn hoá về cùng thang — min-max trên tập câu hỏi có nhãn kèm ECE (expected calibration error theo bins) — rồi mới so sảnh với nhau được; bẫy phổ biến: hiệu chuẩn giỏi trên câu dễ nhưng gãy đúng vùng câu khó (vùng RAG cần nhất), ngưỡng đặt tĩnh trong khi phân phối độ khó của kho truy vấn trôi, và verbalized confidence cao khi tài liệu truy xuất sai (model tự tin vì thấy context — tin nhầm retrieval); tầng này nằm TRÊN các cơ chế ch5 đã có (CRAG chấm score rerank thấp để truy xuất lại) — bài trả lời: khi nào TIN tín hiệu để kích cơ chế tự sửa, khi nào chấp nhận từ chối hẳn.",
  "IDEA-2026-11-31": // Rerank + hybrid + LLM-generated docs → giảm ảo giác — ch5
    "Nếu dựng thật, bắt đầu từ đâu: tái hiện chính con đường mà bài 'Beyond the Query' của toà soạn mở ở phần câu hỏi — hypothetical document (HyDE, arXiv 2210.05479, Gao et al. 2022: LLM sinh tài liệu giả định rồi embed để tra kho thật) thắng recall khi truy vấn và kho dùng ngôn từ khác nhau, NHƯNG tài liệu giả định mang sẵn hallucination của model: sự kiện sai nhưng khớp khuôn dạng — nếu thẳng lấy kết quả làm context thì sai lệch lan vào câu trả lời; vì thế cần hybrid search (BM25 neo từ khoá chính xác + dense bắt nghĩa, gộp bằng reciprocal rank fusion) để danh sách ứng viên luôn còn tài liệu THẬT, rồi rerank bằng cross-encoder chấm CẶP (truy vấn, tài liệu) — tầng duy nhất đọc cả hai đầu — gánh 2 vai: xếp lại thứ hạng sau fusion và LỌC BỎ tài liệu giả định 'trông khớp' nhưng không đối chứng được nội dung thật trong kho; cơ chế giảm ảo giác nằm ở attribution — mỗi claim trong câu trả lời phải truy được tài liệu thật, 'tỷ lệ claim mồ côi' là chỉ số đo trực tiếp: đo trên cùng tập câu hỏi bản HyDE-không-rerank vs HyDE + hybrid + rerank; bẫy phổ biến: bỏ rerank vì đã có fusion RRF (đủ để xếp hạng, KHÔNG đủ để đọc cặp — bỏ sót mâu thuẫn giữa ý truy vấn và tài liệu chỉ khớp bề mặt từ khoá), và để chính hypothetical document vào top-k làm context — vòng tự xác minh giả định của model; đối chiếu trục fusion & rerank chương 2 đã có 7 bài nhưng theo hướng tối ưu recall — bài này gắn rerank vào cơ chế giảm ảo giác (lọc nguồn giả trước khi vào context) nên không lặp.",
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

console.log(`[c1-book-1314-31] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-book-1314-31] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-book-1314-31] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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

console.log(`[c1-book-1314-31] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
