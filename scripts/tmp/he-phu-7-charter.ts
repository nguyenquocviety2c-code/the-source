// TẠO 7 CHARTER GAP "HỆ PHỤ" + DUYỆT CỔNG 1 CHO 5 (TB chỉ thị 02/12 sau báo cáo gap)
//   1. POST /api/ideas → PATCH {converted, bookId} → charter pending_gate1 (code IDEA-2026-12-n)
//   2. POST /api/projects/{id}/book → gán chương chính xác theo cấu trúc sách
//   3. Với 5 charter được TB duyệt: PUT settings angle + POST /api/gates gate-1 approve
// 5 charter duyệt: RAPTOR (ch4) · CRAG (ch5) · ColPali/ColQwen (ch3) · RankGPT/RankLLaMA (ch2) · IDEA-2026-11-145 tiền sử (ch0)
// 3 charter ещё chờ: Contextual Retrieval (ch3) · RAFT (ch5) · MemoRAG/LongRAG (ch3)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH = {
  ch0: "e34477c1-4c33-474f-83f1-84854b8bf911", // Bản đồ tiến hoá RAG
  ch2: "da3926a2-b18c-4be0-938e-ad0a3c7010e0", // Fusion & Rerank
  ch3: "cfbc638f-4c75-4655-ac7c-aaf5c4bce555", // Đơn vị retrieval & nhúng ngữ cảnh
  ch4: "39d8dddf-f073-44fd-b44a-804384e22be1", // Cây tóm tắt & đồ thị tri thức
  ch5: "996c7448-a809-4365-b4aa-c0bce340a06a", // Tự phản tư & sửa lỗi retrieval
}

async function api(path: string, method: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  })
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
  return { ok: res.ok, status: res.status, json }
}

type Gap = {
  key: string
  q: string
  ctx: string
  tags: string[]
  chapterId: string
  approve: boolean
  angle: string
}

const GAP7: Gap[] = [
  {
    key: "RAPTOR",
    q: "Cây tóm tắt đệ quy RAPTOR giúp RAG trả lời câu hỏi tổng hợp như thế nào và vì sao nó vượt trội so với truy xuất phẳng cùng corpus?",
    ctx: "RAPTOR (Recursive Abstractive Processing for Tree-Organized Retrieval, Stanford 2024) dựng cây tóm tắt theo tầng bằng clustering Gaussian mềm trên embedding chunk: câu hỏi tổng quát cần thông tin rải rác nhiều chunk, cây cho phép truy xuất đúng tầng abstraction. Lấp khoảng trống lớn của chương Cây tóm tắt & đồ thị tri thức — hiện chỉ có hierarchical retrieval chung chung, chưa từng đào RAPTOR.",
    tags: ["raptor", "rag", "summarization"],
    chapterId: CH.ch4,
    approve: true,
    angle:
      "Nếu dựng thật, bắt đầu từ đâu: dùng repo chính chủ parthsarthi03/raptor; tham số quyết định chất lượng là ngưỡng cluster GMM soft, độ sâu cây và số cluster tối thiểu khi gom node; bẫy phổ biến là chi phí LLM tổng kết tăng theo số tầng và cây lệch khi corpus lớn — chạy trên tập con, đo độ phủ câu hỏi tổng hợp trước khi phóng toàn kho.",
  },
  {
    key: "CRAG",
    q: "Cơ chế nào cho phép Corrective RAG (CRAG) phát hiện truy xuất kém và tự sửa lỗi bằng viết lại truy vấn cùng tìm kiếm web?",
    ctx: "CRAG (Tencent 2024, arXiv 2401.15884) dùng retrieval evaluator nhẹ (T5 fine-tune) chấm từng tài liệu truy xuất thành Correct/Incorrect/Ambiguous; khi kém sẽ viết lại truy vấn và fallback ra web search kèm knowledge refinement phân mảnh — hệ tự sửa lỗi retrieval chạy thời gian thực. Chương Tự phản tư & sửa lỗi retrieval chưa có bài CRAG — đúng định nghĩa của chương.",
    tags: ["crag", "corrective", "rag"],
    chapterId: CH.ch5,
    approve: true,
    angle:
      "Nếu dựng thật, bắt đầu từ đâu: dựng theo paper — retrieval evaluator T5-large fine-tune, query rewrite kiểu k-entity nhân bản truy vấn, web search fallback; repo cộng chỉ mang tính tham khảo; tham số quyết định chất lượng là ngưỡng confident của evaluator và số truy vấn viết lại; bẫy phổ biến là evaluator chấm sai dẫn rewrite tốn kém không cần thiết — đo precision/recall của evaluator trên bộ gắn nhãn tay trước khi tin nó.",
  },
  {
    key: "ColPali/ColQwen",
    q: "Vì sao ColPali và ColQwen nhúng trang tài liệu dạng ảnh bằng late interaction lại chính xác hơn pipeline OCR rồi truy xuất văn bản?",
    ctx: "ColPali (Illuin 2024) áp late interaction của ColBERT lên ảnh hoá trang PDF: vision-language model sinh multi-vector cho từng patch ảnh trang, bỏ bước OCR; ColQwen2 kế thừa tinh thần với model mở — trực tiếp mở rộng bài ColBERT/PLAID (đang ở Cổng 2) sang tài liệu thị giác. Bổ cho chương Đơn vị retrieval & nhúng ngữ cảnh mảng tài liệu ảnh.",
    tags: ["colpali", "vision", "retrieval"],
    chapterId: CH.ch3,
    approve: true,
    angle:
      "Nếu dựng thật, bắt đầu từ đâu: pip install colpali rồi dùng model colqwen2-v1.0 có sẵn; tham số quyết định chất lượng là độ phân giải ảnh trang, hệ số pool multi-vector và số candidate lấy vào trước khi rerank; bẫy phổ biến là VRAM của index multi-vector tăng nhanh theo số trang — ước lượng dung lượng kho trước khi cam kết hạ tầng, và so chi phí end-to-end với pipeline OCR + text RAG trên cùng bộ tài liệu.",
  },
  {
    key: "RankGPT/RankLLaMA",
    q: "Khi nào reranker listwise bằng LLM như RankGPT, RankZephyr, RankLLaMA vượt reranker cross-encoder nhỏ và chi phí sliding window nằm ở đâu?",
    ctx: "Dòng RankGPT (2023, permutation generation bằng GPT-4) tới RankVicuna, RankZephyr, RankLLaMA (2024) cho LLM xếp hạng toàn danh sách với sliding window, kèm permutation self-consistency giảm lệch — mảng rerank bằng LLM còn trống ở chương Fusion & Rerank (đã có RRF, weighted RRF, cross-modal RRF, reranking paradox).",
    tags: ["rankgpt", "reranking", "listwise"],
    chapterId: CH.ch2,
    approve: true,
    angle:
      "Nếu dựng thật, bắt đầu từ đâu: dùng khung rank-llm (cmu-lelli) hoặc gpt-rank; tham số quyết định chất lượng là window size sliding, top-k vào rerank và số lần lặp permutation self-consistency; bẫy phổ biến là chi phí gọi LLM nhân theo số window — batch và cắt danh sách trước khi xếp; đo trên TREC-DL để so công bằng với cross-encoder nhỏ cùng ngân sách.",
  },
  {
    key: "Contextual Retrieval",
    q: "Cơ chế nào khiến contextual retrieval (nhúng chunk kèm ngữ cảnh do LLM sinh, cộng BM25 contextual và rerank) giảm tỷ lệ truy xuất thất bại tới 49-67 phần trăm?",
    ctx: "Anthropic 9/2024: đặt mỗi chunk trong 50-100 token ngữ cảnh do LLM sinh trước khi nhúng, kết hợp BM25 contextual và cross-encoder rerank — cặp đôi hoàn hảo với bài Late Chunking đã đăng ở chương Đơn vị retrieval & nhúng ngữ cảnh. Chờ lượt sau TB đọc xong 5 bài đầu.",
    tags: ["contextual", "chunking", "embeddings"],
    chapterId: CH.ch3,
    approve: false,
    angle: "",
  },
  {
    key: "RAFT",
    q: "Vì sao fine-tune model với distractor documents theo RAFT lại khiến model chịu nhiễu truy xuất tốt hơn khi tài liệu quan trọng bị đánh mất?",
    ctx: "RAFT (Berkeley 2024) huấn model trả lời trên hỗn hợp tài liệu oracle và distractor kèm chuỗi reasoning — góc nhìn training-time cho chương Tự phản tư & sửa lỗi retrieval, hiện chưa bài nào nói fine-tune chịu nhiễu. Chờ lượt sau.",
    tags: ["raft", "fine-tuning", "robustness"],
    chapterId: CH.ch5,
    approve: false,
    angle: "",
  },
  {
    key: "MemoRAG/LongRAG",
    q: "Khi nào truy xuất đơn vị dài kiểu LongRAG và bộ nhớ prompt kiểu MemoRAG hiệu quả hơn chunk ngắn cho bài toán long-context?",
    ctx: "LongRAG nâng đơn vị truy xuất lên tài liệu dài qua dual-level (chunk nhỏ làm chỉ mục, lecture dài làm ngữ cảnh sinh); MemoRAG dùng KV-cache prompt làm bộ nhớ nhẹ sinh clue truy xuất — hai hướng đơn vị dài cho chương Đơn vị retrieval & nhúng ngữ cảnh, nối tiếp tranh luận Self-Route về long-context vs RAG. Chờ lượt sau.",
    tags: ["longrag", "memorag", "long-context"],
    chapterId: CH.ch3,
    approve: false,
    angle: "",
  },
]

const ANGLE_145 =
  "Nếu lược lại cho sách: dựng trục lịch sử theo mối quan hệ kỹ thuật — ORQA/REALM mở đường học truy xuất bằng pretraining, kNN-LM/RETRO chứng minh truy xuất không cần fine-tune toàn model, FiD mở rộng multi-passage, RAG của Lewis chốt kiến trúc encoder-retriever-generator hiện đại; khi viết ưu tiên bảng so sánh thông số (số passage, bộ nhớ, cách huấn luyện) và chỉ ra kỹ thuật nào còn sống trong hệ hiện đại (chunk nhỏ, BM25 hybrid, hybrid dense-sparse)."

async function main() {
  const created: { key: string; code: string; id: string }[] = []

  for (const g of GAP7) {
    const idea = await api("/api/ideas", "POST", {
      question: g.q,
      context: g.ctx,
      domain: "formal",
      tags: g.tags,
    })
    if (!idea.ok) {
      console.log(`[${g.key}] ✗ POST idea LỖI ${idea.status}: ${JSON.stringify(idea.json)}`)
      continue
    }
    const conv = await api("/api/ideas", "PATCH", {
      id: idea.json!.id,
      status: "converted",
      bookId: BOOK_ID,
    })
    if (!conv.ok || !conv.json?.projectCode) {
      console.log(`[${g.key}] ✗ PATCH converted LỖI ${conv.status}: ${JSON.stringify(conv.json)}`)
      continue
    }
    const projectId = String(conv.json.projectId)
    const code = String(conv.json.projectCode)
    const book = await api(`/api/projects/${projectId}/book`, "POST", {
      bookId: BOOK_ID,
      chapterId: g.chapterId,
    })
    console.log(
      `[${g.key}] charter ${code} ${book.ok ? "→ gán chương OK" : "✗ gán chương LỖI"} (ch ${g.chapterId.slice(0, 8)}) — ${book.ok ? (book.json!.chapter as Record<string, unknown>)?.title : ""}`
    )
    created.push({ key: g.key, code, id: projectId })
  }

  // ── DUYỆT CỔNG 1 cho 5 charter (4 gap mới + IDEA-145 tiền sử) ──
  const approved: { key: string; code: string }[] = []
  for (const g of GAP7.filter((x) => x.approve)) {
    const c = created.find((x) => x.key === g.key)
    if (!c) continue
    const put = await api(`/api/projects/${c.id}/settings`, "PUT", { angles: [g.angle] })
    const gate = await api("/api/gates", "POST", { gate: 1, entityId: c.id, decision: "approve" })
    console.log(
      `[${g.key}] ${c.code} — angle ${put.ok ? "OK" : `LỖI ${put.status}`} · Cổng 1 ${gate.ok ? "ĐÃ DUYỆT → active" : `LỖI ${gate.status}: ${JSON.stringify(gate.json)}`}`
    )
    if (gate.ok) approved.push({ key: g.key, code: c.code })
  }
  {
    // IDEA-2026-11-145 (tiền sử 2020–2022) — charter có sẵn từ 30/11, chương 0
    const p145 = await db.project.findUnique({
      where: { code: "IDEA-2026-11-145" },
      select: { id: true, status: true },
    })
    if (p145 && p145.status === "pending_gate1") {
      const put = await api(`/api/projects/${p145.id}/settings`, "PUT", { angles: [ANGLE_145] })
      const gate = await api("/api/gates", "POST", {
        gate: 1,
        entityId: p145.id,
        decision: "approve",
      })
      console.log(
        `[tiền sử] IDEA-2026-11-145 — angle ${put.ok ? "OK" : `LỖI ${put.status}`} · Cổng 1 ${gate.ok ? "ĐÃ DUYỆT → active" : `LỖI ${gate.status}`}`
      )
      if (gate.ok) approved.push({ key: "tiền sử", code: "IDEA-2026-11-145" })
    } else {
      console.log(`[tiền sử] IDEA-2026-11-145 trạng thái lạ: ${p145?.status ?? "không tìm thấy"}`)
    }
  }

  // ── Verify đọc lại từ DB ──
  console.log("\n=== VERIFY ===")
  const ps = await db.project.findMany({
    where: { bookId: BOOK_ID, code: { in: [...created.map((c) => c.code), "IDEA-2026-11-145"] } },
    select: { code: true, status: true, chapterId: true, settings: true },
  })
  for (const p of ps) {
    console.log(
      `${p.code} | ${p.status.padEnd(14)} | ch ${p.chapterId?.slice(0, 8) ?? "—"} | angle: ${p.settings ? "có" : "—"}`
    )
  }
  console.log(`\nĐÃ DUYỆT CỔNG 1 (${approved.length}): ${approved.map((a) => `${a.key}=${a.code}`).join(" · ")}`)
  console.log(
    `CHỜ CỔNG 1 (lượt sau): ${GAP7.filter((g) => !g.approve).map((g) => g.key).join(" · ")} + 13 charter đã xếp từ 30/11`
  )
}

main()
  .catch((e) => {
    console.error("LỖI:", e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
