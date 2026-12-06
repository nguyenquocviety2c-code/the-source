// DUYỆT CỔNG 1 CHO 3 CHARTER SÁCH CUỐI CÙNG (TB chỉ thị phiên này — stt 10/11/12 danh sách chốt):
//   - IDEA-2026-11-75 Adaptive retrieval depth theo độ phức tạp câu hỏi (ch6 Router & Agentic)
//   - IDEA-2026-12-15 Regression testing cho pipeline retrieval (ch8 Đo lường)
//   - IDEA-2026-12-16 Tự dựng golden set thực hành (ch8 Đo lường)
// rồi pha research TỪNG đề tài → bài tự đóng gói lên CỔNG 2 (pending_gate2) — DỪNG ĐÓ
// chờ TB duyệt tay. QUY TẮC a: KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger.
//
// Idempotent — gọi lặp đến khi in "ALL DONE" (single-flight 1 POST/lượt, cooldown 429).
// Chạy: (unset DATABASE_URL; BUDGET_S=540 bun scripts/tmp/c1-75-15-16.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BUDGET_MS = Number(process.env.BUDGET_S ?? 540) * 1000 // 9 phút/lượt
const FETCH_MS = 8.5 * 60 * 1000
const POST_LIMIT = Number(process.env.POST_LIMIT ?? 1) // single-flight: 1 POST research/lượt
const COOLDOWN_MS = Number(process.env.COOLDOWN_S ?? 240) * 1000
const t0 = Date.now()

const RUN_ORDER = [
  "IDEA-2026-11-75", // Adaptive retrieval depth theo độ phức tạp — ch6
  "IDEA-2026-12-15", // Regression testing pipeline retrieval — ch8
  "IDEA-2026-12-16", // Tự dựng golden set thực hành — ch8
]

const BUILD_ANGLES: Record<string, string> = {
  "IDEA-2026-11-75": // Adaptive retrieval depth theo độ phức tạp câu hỏi — ch6
    "Nếu dựng thật, bắt đầu từ đâu: tách hai việc hay bị trộn vào nhau — đo độ phức tạp câu hỏi (tín hiệu) và chọn độ sâu truy xuất (hành động). Phần ĐO, xếp theo chi phí tăng dần: (1) proxy bề mặt không cần LLM — độ dài truy vấn, số named entity, liên từ đối chiếu ('so sánh', 'giữa', 'cả A và B'), dấu hiệu đòi nhiều tài liệu; (2) classifier độ phức tạp như Adaptive-RAG (Jeong et al., NAACL 2024, arXiv 2403.14403) huấn trên nhãn no-retrieval / single-step / multi-step — chính là hướng 'Question Complexity Routing' đã có ở ch6, bài NÀY đi tiếp một bậc: (3) định lượng sâu liên tục bằng đếm bước trong plan phân rã (LLM phân rã câu hỏi thành sub-question; số bước ≈ số hop) và self-consistency (Wang et al., arXiv 2203.03171: sinh câu trả lời nhiều lần ở độ sâu nông — hai lượt trùng nhau thì câu hỏi không cần đi sâu). Phần HÀNH ĐỘNG: depth không nhị phân mà NGÂN SÁCH — số vòng truy xuất × top-k mỗi vòng; 1-hop một lần recall 5-10 tài liệu, multi-hop tăng dần theo bước plan. TRẦN ĐÁNG TRẢ ở quy mô lớn — câu hỏi mấu chốt của charter: mỗi hop thêm một lần embed + retrieval + đọc tài liệu nên chi phí tăng theo bậc, trong khi phân phối truy vấn thật thường nghiêng đầu đơn giản; quyết định ngưỡng 'xứng đáng đi sâu' theo chi phí đo nhầm bất đối xứng: đo nhầm dễ → sâu = đốt tiền đều đặn, đo nhầm khó → nông = trả lời sai một lần đắt; quy tắc chốt: nhỏ nhất hoá tổng chi phí kỳ vọng trên phân phối truy vấn thật, không đặt ngưỡng đối xứng. Bẫy: proxy bề mặt nhạy với MIỀN (truy vấn tài chính luôn 'phức tạp' theo proxy) nên phải chuẩn hoá theo domain trước khi so; self-consistency cao khi cả hai lượt nông cùng sai trên cùng tài liệu sai; và FLARE/DRAGIN đã có ở ch6 quyết KHI NÀO truy xuất giữa lúc sinh văn bản — bài này quyết NGÂN SÁCH TRƯỚC khi bắt đầu, không trùng.",
  "IDEA-2026-12-15": // Regression testing pipeline retrieval — ch8
    "Nếu dựng thật, bắt đầu từ đâu: chốt bộ tín hiệu 3 tầng, mỗi tầng gắn một loại thay đổi gây suy giảm âm thầm. (1) Tầng ĐẦU VÀO — drift phân phối truy vấn: PSI (population stability index, mượn từ chấm điểm tín dụng) trên histogram token truy vấn mới so chu kỳ nền + khoảng cách centroid embedding của lô truy vấn theo tuần; drift truy vấn không làm hỏng pipeline nhưng làm golden set lỗi thời. (2) Tầng THÀNH PHẦN — mỗi lần đổi chunking / reranker / mô hình nhúng chạy lại canary: recall@k và MRR trên bộ câu hỏi mốc cố định (nhạy nhất với đổi retrieval), NDCG (nhạy với đổi reranker), kèm top-k stability — Jaccard của danh sách tài liệu truy xuất trước/sau đổi; phải giữ metric theo từng mức k vì suy giảm đuôi (top-1 vẫn ổn, top-5 gãy) biến mất trong metric tổng hợp. (3) Tầng KHO — đổi mô hình nhúng bắt buộc tái nhúng TOÀN kho trước khi so bất kỳ điều gì: so phân phối khoảng cách kề cận trung bình (mean nearest-neighbour cosine) trước/sau, tuyệt đối KHÔNG so score cosine giữa hai phiên bản nhúng khác thang; tái nhúng một nửa kho tạo hiệu ứng 'hỗn hợp phiên bản' tệ hơn đổi toàn bộ. Xung quanh: mọi merge qua CI đánh giá retrieval tự động trên canary (không cần LLM judge); pin version judge model — đổi phiên bản judge cũng là một lần đổi pipeline và phải chạy lại cross-judge, nối thẳng tới bài thiên lệch LLM-as-judge đã có ở ch8: faithfulness RAGAS trôi theo phiên bản judge chứ không theo chất lượng thật. Điều khác 4 bài ch8 đã có (đều về CÁCH CHẤM): bài này về VẬN HÀNH — đổi gì, đo gì, so với đâu, ngưỡng nào vàng trước khi người dùng phàn nàn.",
  "IDEA-2026-12-16": // Tự dựng golden set thực hành — ch8
    "Nếu dựng thật, bắt đầu từ đâu: 3 nguồn mẫu đối lập nhau — truy vấn từ log thật (tính đại diện cao, không nhãn), sinh từ tài liệu trong kho (nhãn tự động, nhưng lệch khỏi cách người dùng thật hỏi), tay viết theo taxonomy chủ đề (độ phủ, đắt và trống trải); không chọn 1 nguồn mà GHÉP: phân cụm k-means trên embedding toàn bộ truy vấn log thật, mỗi cụm rút tỷ lệ theo tần suất (ghi nhãn cụm để tính trọng số lại được) + chèn tay 10-20% truy vấn đuôi hiếm — độ phủ và tính đại diện đánh đổi trực tiếp: lấy đều theo cụm thì đại diện log nhưng mù đuôi, lấy đều theo chủ đề thì đủ đuôi nhưng mất nhạy trên đầu phân phối. CỠ MẪU NHỎ NHẤT — câu hỏi mấu chốt của charter: đổi reranker là phép PAIRED (cùng câu hỏi qua 2 hệ) nên dùng McNemar trên cặp đúng/sai từng câu: với chừng 8-10% câu bị đảo kết quả khi đổi reranker, vài trăm câu (~200-300) đủ cho chênh lệch 5 điểm có khoảng tin cậy 95% không trùm 0; nhỏ hơn thì bootstrap CI méo; hạn dưới thực dụng 50-100 câu/nhóm chủ đề, kèm inter-annotator agreement (Cohen kappa >= 0.7) để nhãn đáng tin — thư giãn tiêu chí 'đúng' xuống mức claim (claim-level dễ tin tưởng hơn khớp toàn câu trả lời). Bẫy: golden set phình mãi mà không tăng nhạy (thêm câu chỉ thu hẹp CI, không phát hiện gì mới); đóng băng lâu ngày hệ bị 'học giải' golden set — thay 10-20% câu mỗi quý từ log mới; và tài liệu trong kho bị sửa/xoá làm nhãn cũ sai — gắn nhãn phiên bản kho vào từng câu mốc. Điều khác 4 bài ch8 đã có (đều về scoring và thiên lệch judge): bài này là công cụ chính sinh ra chính các bộ câu mốc mà mọi bài ch8 kia đều giả định đã có.",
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

console.log(`[c1-75-15-16] ${new Date().toISOString()} — ngân sách ${(BUDGET_MS / 60000).toFixed(1)} phút · single-flight ${POST_LIMIT} POST/lượt`)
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
  console.log(`[c1-75-15-16] single-flight: job ${anyRunningResearch.id.slice(0, 8)} [${rp?.code ?? "?"}] đang chạy bước ${runStep?.name ?? "?"} — lượt này chỉ poll`)
}

for (const code of RUN_ORDER) {
  if (left() <= 60_000) {
    console.log("[c1-75-15-16] hết ngân sách — kết thúc lượt, gọi lại để tiếp tục")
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

console.log(`[c1-75-15-16] lượt này: ${doneCount}/${RUN_ORDER.length} xong · còn ${RUN_ORDER.length - doneCount} đề tài`)
if (doneCount >= RUN_ORDER.length)
  console.log(`ALL DONE — ${RUN_ORDER.length}/${RUN_ORDER.length} đề tài xử lý xong (Cổng 2 chờ TB duyệt hoặc TB đã đăng) — KHÔNG tự duyệt Cổng 2`)
await db.$disconnect()
