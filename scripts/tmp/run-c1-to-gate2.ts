// DUYỆT CỔNG 1 cho 8 charter HỆ C1 (TB chỉ thị 30/11 — mục H, docs/RAG-BOOK-COVERAGE-GAPS.md)
// rồi triển khai research TỪNG đề tài qua app API → bài viết xong tự đóng gói lên
// CỔNG 2 (status pending_gate2 + GateDecision gate-2 pending) — DỪNG ĐÓ để chờ TB duyệt tay.
//
// QUY TẮC a (TB 30/11): KHÔNG tự duyệt Cổng 2, KHÔNG đăng Blogger — chỉ đăng sau
// phán quyết của TB tại Cổng 2.
//
// Từng đề tài:
//   1) PUT /api/projects/{id}/settings — thêm angle "Nếu dựng thật, bắt đầu từ đâu"
//      (chốt biên tập mục I(b): 3–4 câu repo/tham số/bẫy — KHÔNG dùng khối code)
//   2) POST /api/gates {gate:1, decision:approve} → charter thành dự án active
//   3) POST /api/pipeline {phase:"research", projectId} — chạy chuỗi
//      collect → outline → draft → length/purity → fact_check → review(3) →
//      gate2_package (kèm minh hoạ + AUTO-VI job dịch preview)
//   4) Đọc DB (read-only) xác nhận bài đến pending_gate2
//
// Chạy nền: nohup bun scripts/tmp/run-c1-to-gate2.ts > scripts/tmp/c1-run.log 2>&1 &
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"

// 8 hệ C1 theo đúng thứ tự ưu tiên mục H (IDEA-126…132 + 147)
const RUN_ORDER = [
  "IDEA-2026-11-126", // GraphRAG (kiến trúc)
  "IDEA-2026-11-127", // LightRAG
  "IDEA-2026-11-128", // LazyGraphRAG
  "IDEA-2026-11-129", // ColBERT / late interaction
  "IDEA-2026-11-130", // Late chunking
  "IDEA-2026-11-131", // MemGPT/Letta, Mem0, Zep/Graphiti
  "IDEA-2026-11-132", // Self-Route
  "IDEA-2026-11-147", // RAGAS / ARES / TruLens
]

// Angle "Nếu dựng thật, bắt đầu từ đâu" — chốt biên tập mục I(b), không khối code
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

async function callApi(path: string, method: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    // Bun fetch tự cắt kết nối sau ~300s mặc định — pha research có thể chạy
    // ~20 phút → tắt timeout (chỉ ảnh hưởng driver này, không đụng server).
    timeout: false,
  } as RequestInit & { timeout: false })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    /* non-JSON response */
  }
  return { ok: res.ok, status: res.status, json, text: text.slice(0, 500) }
}

console.log(`[c1] khởi động ${new Date().toISOString()} — 8 charter hệ C1 → Cổng 2, chờ TB duyệt`)

for (const code of RUN_ORDER) {
  const banner = "═".repeat(72)
  console.log(`\n${banner}\n[${code}] ${new Date().toISOString().slice(11, 19)} UTC`)
  const p = await db.project.findUnique({
    where: { code },
    select: { id: true, title: true, status: true, chapter: { select: { title: true, order: true } } },
  })
  if (!p) {
    console.log(`[${code}] ✗ KHÔNG TÌM THẤY — bỏ qua`)
    continue
  }
  console.log(`[${code}] đề tài: ${p.title?.slice(0, 90)}`)
  console.log(`[${code}] chương ${p.chapter?.order} — ${p.chapter?.title?.slice(0, 60)}`)

  // 1) Cài đặt đề tài: angle "Nếu dựng thật, bắt đầu từ đâu" (mục I(b))
  const angle = BUILD_ANGLES[code]
  const put = await callApi(`/api/projects/${p.id}/settings`, "PUT", { angles: [angle] })
  console.log(`[${code}] settings angle → ${put.ok ? "OK" : `LỖI ${put.status}: ${put.text}`}`)

  // 2) Duyệt Cổng 1
  const gate = await callApi("/api/gates", "POST", { gate: 1, entityId: p.id, decision: "approve" })
  if (!gate.ok || !gate.json?.ok) {
    console.log(`[${code}] ✗ duyệt Cổng 1 LỖI ${gate.status}: ${gate.text}`)
    continue
  }
  const effects = (gate.json?.effects as string[]) ?? []
  console.log(`[${code}] CỔNG 1 ĐÃ DUYỆT — ${(effects[0] ?? "").slice(0, 110)}`)

  // 3) Pha research riêng đề tài này (chỉ 1 project — không quét cả hàng đợi 25 active)
  const t0 = Date.now()
  try {
    const r = await callApi("/api/pipeline", "POST", { phase: "research", projectId: p.id })
    const mins = ((Date.now() - t0) / 60000).toFixed(1)
    if (r.ok) {
      console.log(`[${code}] research XONG sau ${mins} phút — jobId ${(r.json as { jobId?: string })?.jobId ?? "?"}`)
    } else {
      console.log(`[${code}] research LỖI sau ${mins} phút — ${r.status}: ${r.text}`)
    }
  } catch (e) {
    console.log(`[${code}] research VĂNG NGOẠI LỆ: ${(e as Error).message}`)
  }

  // 4) Xác nhận trạng thái bài (read-only)
  const arts = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { status: true, title: true, wordCount: true },
  })
  for (const a of arts) {
    console.log(`[${code}] bài: ${a.status} · ${a.wordCount ?? "?"} từ — ${a.title.slice(0, 80)}`)
  }
  const packaged = arts.some((a) => a.status === "pending_gate2")
  console.log(`[${code}] ${packaged ? "✓ ĐÃ ĐẾN CỔNG 2 — chờ TB duyệt tay (KHÔNG tự duyệt)" : "✗ CHƯA đến Cổng 2 — cần kiểm tra lại"}`)
}

console.log(`\n${"═".repeat(72)}\n[c1] HOÀN TẤT vòng chạy ${new Date().toISOString()}`)
await db.$disconnect()
