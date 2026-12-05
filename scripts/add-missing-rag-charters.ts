// THE SOURCE — BỔ SUNG CHARTER CHO 22 HỆ RAG CÒN THIẾU CỦA SÁCH (29/11/2026)
// Chạy: (unset DATABASE_URL; bun scripts/add-missing-rag-charters.ts)
//
// Bối cảnh: docs/RAG-BOOK-COVERAGE-GAPS.md (mục C + F) cho thấy backlog 120 charter
// ở Cổng 1 phủ tốt CHỦ ĐỀ nhưng 0/8 hệ ưu tiên cao (C1) và ~6/10 hệ trung bình (C2)
// không có charter nào chạm substance — module Ý tưởng cũng không có sẵn (đã rà
// 114 ý tưởng new/exploring, 0 khớp). TB chỉ thị 29/11: bổ sung ĐỦ đề tài để cuốn
// "Bản đồ các hệ thống RAG hiện đại" sau này hoàn thành trọn vẹn 22 hệ còn thiếu.
//
// Quy trình mỗi hệ — đi qua API của app, đúng nút TB bấm trong UI:
//   1. POST   /api/ideas                     → tạo ý tưởng (origin "tb")
//   2. PATCH  /api/ideas {status: converted, bookId} → "Đã thành đề tài" (sinh charter
//      IDEA-2026-11-N ở Cổng 1 + GateDecision pending)
//   3. POST   /api/projects/{id}/book       → gán sẵn vào chương của sách
//
// Idempotent: mỗi hệ có khoá nhận diện riêng (KEY) — charter nào trùng khoá đã tồn
// tại (bất kể trạng thái) thì bỏ qua, chạy lại không nhân bản.
const API = "http://localhost:3000"
const BOOK_SLUG = "ban-do-cac-he-thong-rag-hien-dai"

type Sys = {
  KEY: string // khoá idempotency — chuỗi đặc hiệu, không xuất hiện ở charter cũ
  label: string // tên hệ để log
  question: string // câu hỏi nghiên cứu (trở thành title charter)
  context: string // vì sao đáng khai thác (trở thành scopeIn)
  field: string // phân loại module Ý tưởng (src/lib/idea-field.ts)
  tags: string[]
  chapterOrder: number // chương sách sẽ gán sẵn
}

// ── 22 HỆ CÒN THIẾU theo docs/RAG-BOOK-COVERAGE-GAPS.md: C1 (8) → C2 (10) → C3 (4) ──
const SYSTEMS: Sys[] = [
  // ══ C1 — 8 hệ ưu tiên cao ══
  {
    KEY: "graphrag của microsoft",
    label: "GraphRAG (kiến trúc)",
    question:
      "Cơ chế nào khiến GraphRAG của Microsoft — trích thực thể, gom cộng đồng Leiden, tổng kết bằng LLM rồi truy vấn theo hai chế độ local/global — trả lời tốt hơn retrieval phẳng những câu hỏi toàn kho, và chi phí xây community summary đó có thực sự xứng đáng?",
    context:
      "Chương 4 đã có bài xây KG tự động + lỗi lan truyền (The Silent Cascade) nhưng chưa có bài về chính kiến trúc GraphRAG — mảnh lớn nhất còn thiếu của chương đồ thị tri thức. Toà soạn đang chạy Leiden + digest domain hằng đêm: bài đối chiếu trực tiếp hai cách dùng community summary.",
    field: "knowledge_graph",
    tags: ["rag", "graphrag", "community"],
    chapterOrder: 4,
  },
  {
    KEY: "lightrag",
    label: "LightRAG",
    question:
      "Tại sao LightRAG lại đạt chất lượng gần GraphRAG với chi phí thấp hơn nhiều nhờ đồ thị hai tầng local-global và truy xuất kết hợp, và ở quy mô kho nào thì sự đánh đổi giá rẻ này trở nên đáng giá?",
    context:
      "Bản 'GraphRAG giá rẻ': bỏ summarization toàn bộ cộng đồng, thay bằng hai chế độ truy vấn trên đồ thị gọn hơn. Đúng kiểu truy xuất neighbor 1-hop mà toà soạn đang chạy — mảnh đối trọng chi phí cho chương 4.",
    field: "knowledge_graph",
    tags: ["rag", "lightrag", "graphrag"],
    chapterOrder: 4,
  },
  {
    KEY: "lazygraphrag",
    label: "LazyGraphRAG",
    question:
      "Cơ chế nào cho phép LazyGraphRAG trì hoãn việc tổng kết cộng đồng đến đúng lúc truy vấn mà vẫn đạt chất lượng ngang GraphRAG với một phần nhỏ chi phí, và khi nào sự 'lười' theo nhu cầu này bị phá sản?",
    context:
      "Nhánh tiết kiệm của họ GraphRAG (Microsoft 2024): index rẻ + summarization lười theo nhu cầu. Đối chiếu trực tiếp với mini-RAPTOR digest theo lịch đêm của toà soạn — cùng câu hỏi 'nên tổng kết sớm hay tổng kết lúc cần'.",
    field: "knowledge_graph",
    tags: ["rag", "lazygraphrag", "graphrag"],
    chapterOrder: 4,
  },
  {
    KEY: "colbert",
    label: "ColBERT / late interaction",
    question:
      "Cơ chế late interaction của ColBERT — biểu diễn từng token rồi chấm maxsim lúc truy vấn — thắng bi-encoder một-vector ở điểm nào, và PLAID giảm chi phí multi-vector xuống mức nào để đáng dùng ngoài phòng thí nghiệm?",
    context:
      "Chương 2 đã dày bài RRF nhưng chưa có mặt bên 'rerank học sâu': ColBERT là hệ tiêu biểu nhất của nhánh late interaction — mảnh bắt buộc để bản đồ fusion & rerank trọn vẹn. Đối chiếu với kho nguồn đang embed 1 vector/đoạn.",
    field: "retrieval_rag",
    tags: ["rag", "colbert", "rerank"],
    chapterOrder: 2,
  },
  {
    KEY: "late chunking",
    label: "Late chunking",
    question:
      "Vì sao late chunking — nhúng tài liệu dài TRƯỚC rồi mới cắt chunk sau — giữ được ngữ cảnh xuyên chunk mà vẫn rẻ hơn re-embed toàn kho, và khi nào chunk-trước-nhúng-sau vẫn là lựa chọn đúng?",
    context:
      "Chương 3 đã có contextual retrieval (Anthropic); late chunking (Jina AI 2024) là mảnh song hành còn thiếu — cùng giải bài ngữ cảnh xuyên chunk nhưng theo hướng ngược. Toà soạn vừa re-embed toàn kho ~10M token: bài so sánh chi phí dùng số liệu thật.",
    field: "embeddings",
    tags: ["rag", "late-chunking", "chunking"],
    chapterOrder: 3,
  },
  {
    KEY: "memgpt",
    label: "Họ bộ nhớ dài hạn (MemGPT/Letta, Mem0, Zep/Graphiti)",
    question:
      "Họ hệ nhớ dài hạn MemGPT/Letta, Mem0, Zep/Graphiti tổ chức bộ nhớ theo tầng và gắn mốc thời gian khác memory index kiểu HippoRAG ở chỗ nào, và hệ nào đáng dùng khi không có người dùng đa lượt như toà soạn?",
    context:
      "Trục 'memory as a service' chưa có bài trong sách — chương 4 mới chỉ có memory index (HippoRAG). Zep/Graphiti với temporal knowledge graph gần nhất với GraphNode + pubDate của toà soạn: bài vạch ranh giới giữa 'chỉ mục để tra' và 'bộ nhớ để sống'.",
    field: "knowledge_graph",
    tags: ["rag", "memory", "memgpt"],
    chapterOrder: 4,
  },
  {
    // KEY "ragas" va chạm tiêu đề charter cũ RAGS-12 ("Đo lường RAG: RAGAS, ARES…")
    // — bài đã publish của RAGS-12 chỉ về bias LLM-judge + golden set, KHÔNG phủ
    // bộ metric RAGAS → vẫn cần charter riêng, dùng khoá đặc hiệu "trulens".
    KEY: "trulens",
    label: "RAGAS / ARES / TruLens",
    question:
      "Bộ metric faithfulness, answer relevancy, context precision của RAGAS — cùng ARES và TruLens — đo được gì mà LLM-as-judge tổng quát không đo được, và các chỉ số này lệch với con người ở đoạn nào?",
    context:
      "Chương 8 đặt tên RAGAS ngay tiêu đề nhưng mới chỉ có bài bias của judge + golden set — chưa có bài về chính bộ metric. Subtitle sách cũng đích danh RAGAS. Đối chiếu với rubric 7 tiêu chí + golden set 80 câu của toà soạn.",
    field: "evaluation",
    tags: ["rag", "ragas", "evaluation"],
    chapterOrder: 8,
  },
  {
    KEY: "self-route",
    label: "Self-Route",
    question:
      "Cơ chế self-route — quyết định TỪNG truy vấn nên retrieve hay nhét long-context thẳng vào model — tối ưu chi phí-chất lượng ở đâu so với luôn-RAG, và ngưỡng chuyển đổi phụ thuộc vào gì?",
    context:
      "Adaptive-RAG (đã có bài) route theo độ phức tạp câu hỏi; self-route route theo quyết định 'có retrieve hay không' — mảnh quyết định đầu pipeline mà chương 6 chưa phủ. Bài tính toán bằng giá token thật của hai nhánh.",
    field: "retrieval_rag",
    tags: ["rag", "self-route", "routing"],
    chapterOrder: 6,
  },
  // ══ C2 — 10 hệ trung bình ══
  {
    KEY: "dragin",
    label: "DRAGIN",
    question:
      "DRAGIN dùng chính sự tự phản tư của model để quyết định KHI NÀO retrieve và TRUY VẤN GÌ giữa chừng lúc sinh văn bản — khác FLARE đo độ tự tin theo token ở chỗ nào, và cái giá phải trả là gì?",
    context:
      "Láng giềng trực tiếp của FLARE nhưng trục khác: thay vì entropy token, DRAGIN đọc nhu cầu thông tin từ chính quá trình sinh. Chương 6 có bài FLARE rồi — DRAGIN là mảnh đối trọng còn thiếu của trục retrieve chủ động.",
    field: "retrieval_rag",
    tags: ["rag", "dragin", "active-retrieval"],
    chapterOrder: 6,
  },
  {
    KEY: "speculative rag",
    label: "Speculative RAG + ITER-RETGEN",
    question:
      "Vì sao Speculative RAG để model nhỏ soạn nháp rồi mới cho model lớn kiểm chứng lại lại rẻ hơn viết trực tiếp, và vòng lặp ITER-RETGEN retrieve-generate-re-retrieve nên dừng ở đâu để không lặp vô ích?",
    context:
      "Hai hệ tiết kiệm bằng 'nháp nhanh - kiểm chứng chậm', khớp trực tiếp với pipeline factcheck 2 tầng của toà soạn. Chương 5 mới có Self-RAG và CRAG — mảnh draft-verify và vòng lặp còn thiếu.",
    field: "retrieval_rag",
    tags: ["rag", "speculative-rag", "iter-retgen"],
    chapterOrder: 5,
  },
  {
    KEY: "search-o1",
    label: "Search-o1",
    question:
      "Cơ chế pause-reason-search-resume của Search-o1 xen tìm kiếm vào giữa chuỗi suy luận của reasoning model khác agentic search thường ở điểm nào, và chất lượng suy luận tăng thật hay chỉ trông có vẻ sâu hơn?",
    context:
      "Mảnh reasoning-model + retrieval 2025 của chương 6, nối tiếp Deep Research. Đối chiếu với pipeline 5 vai của toà soạn: khi đã có factcheck cuối dòng thì còn cần xen search giữa suy luận không?",
    field: "llm_agents",
    tags: ["rag", "search-o1", "agentic"],
    chapterOrder: 6,
  },
  {
    KEY: "step-back",
    label: "Step-back prompting",
    question:
      "Khi nào lùi một bậc hỏi khái niệm tổng quát trước rồi mới tra (step-back prompting) lại cho retrieval chính xác hơn truy vấn trực tiếp, và cơ chế nào quyết định mức lùi tối ưu?",
    context:
      "Vệ tinh gốc của chương biến đổi truy vấn — kế hoạch series ngày 16/11 đã đặt nhưng chưa có bài. Đối chiếu với việc rewrite truy vấn CRAG-lite 2 vòng đang chạy trong toà soạn.",
    field: "retrieval_rag",
    tags: ["rag", "step-back", "query"],
    chapterOrder: 1,
  },
  {
    KEY: "sirerag",
    label: "SiReRAG",
    question:
      "SiReRAG xây đơn vị truy xuất đa hạt trên collapsing và semantic triple — nhiều độ phân giải cùng lúc — giải câu hỏi toàn cục lẫn cục bộ tốt hơn cây tóm tắt một chiều ở cơ chế nào?",
    context:
      "Chương 4 có RAPTOR (cây tóm tắt) và HippoRAG; SiReRAG là mảnh đa hạt độ phân giải còn thiếu — tham chiếu trực tiếp cho việc mở rộng digest tầng 3 của toà soạn.",
    field: "knowledge_graph",
    tags: ["rag", "sirerag", "graphrag"],
    chapterOrder: 4,
  },
  {
    KEY: "structrag",
    label: "StructRAG",
    question:
      "Cơ chế nào khiến StructRAG chọn cấu trúc hoá phù hợp theo loại câu hỏi — bảng, đồ thị hay danh mục — rồi truy vấn trên cấu trúc đó vượt trội retrieval phẳng, và router cấu trúc này học từ dữ liệu được không?",
    context:
      "Đối chiếu trực tiếp với soft-router theo loại câu hỏi của toà soạn (mô tả/nhân quả/dự báo). Chương 6 có router phức tạp (Adaptive-RAG) nhưng chưa có router cấu trúc — mảnh riêng của bản đồ.",
    field: "knowledge_graph",
    tags: ["rag", "structrag", "routing"],
    chapterOrder: 6,
  },
  {
    KEY: "gnn-rag",
    label: "KAPING / GNN-RAG / SubgraphRAG",
    question:
      "Họ KG-RAG chọn subgraph bằng GNN — KAPING, GNN-RAG, SubgraphRAG — thu hẹp vùng tìm trên đồ thị tri thức lớn bằng cơ chế nào so với Personalized PageRank của HippoRAG, và khi nào GNN quá đắt để đáng dùng?",
    context:
      "Chương 4 có subgraph trong khung agentic (MegaRAG) nhưng chưa có họ GNN-RAG chính thống — mảnh kỹ thuật chọn subgraph còn thiếu của bản đồ đồ thị tri thức.",
    field: "knowledge_graph",
    tags: ["rag", "gnn-rag", "subgraph"],
    chapterOrder: 4,
  },
  {
    KEY: "hipporag 2",
    label: "HippoRAG 2",
    question:
      "HippoRAG 2 nâng cấp không tham số liên tục học — hiểu sâu hơn, đo lường tốt hơn bản 1 — bằng cách gắn chặt truy xuất PageRank với khả năng hiểu của model ở cơ chế nào, và phải bỏ gì để đổi lấy điều đó?",
    context:
      "Sách đã có bài HippoRAG bản 1 (hippocampal memory indexing); bản 2 (2025) với continual learning không tham số là mảnh nâng cấp bắt buộc để bản đồ cập nhật 2025.",
    field: "knowledge_graph",
    tags: ["rag", "hipporag", "hipporag-2"],
    chapterOrder: 4,
  },
  {
    KEY: "dense x",
    label: "Proposition retrieval (Dense X / PROPS)",
    question:
      "Khi nào lấy mệnh đề tự nhiên (proposition) làm đơn vị truy xuất — Dense X, PROPS — cho chính xác hơn chunk lẫn tài liệu nguyên, và vì sao biên giới mệnh đề lại khó cắt hơn biên giới câu?",
    context:
      "Chương 3 có đơn vị tài liệu vs đồ thị; mảnh thứ ba của tam giác đơn vị truy xuất — mệnh đề — chưa có bài. Đối chiếu với việc toà soạn tra theo nguồn + digest thay vì chunk.",
    field: "retrieval_rag",
    tags: ["rag", "proposition", "retrieval-units"],
    chapterOrder: 3,
  },
  {
    KEY: "dspy",
    label: "DSPy",
    question:
      "Cơ chế compile của DSPy — tối ưu toàn pipeline theo metric trên golden set thay vì chỉnh prompt tay từng mảnh — khác tối ưu rời rạc chỗ nào, và golden set 80 câu của toà soạn đã đủ để compile chưa?",
    context:
      "Mảnh cuối chương 8: từ đo lường sang tối ưu. Golden set 80 câu + qrels của toà soạn chính là 'training set' theo đúng tinh thần DSPy — bài nối đo lường với tối ưu hoá pipeline.",
    field: "evaluation",
    tags: ["rag", "dspy", "evaluation"],
    chapterOrder: 8,
  },
  // ══ C3 — 4 hệ tùy chọn (đủ để 'bản đồ' trọn vẹn) ══
  {
    KEY: "gptcache",
    label: "GPTCache / semantic caching",
    question:
      "Semantic caching kiểu GPTCache tiết kiệm bao nhiêu khi câu hỏi mới TRÙNG NGHĨA chứ không trùng chữ với câu đã trả lời, và ngưỡng tương đồng nào để cache mà không trả lời lạc đề?",
    context:
      "Trục vận hành - ngân sách của chương 6. Toà soạn mới có cache embed câu hỏi thủ công 256 câu — bài tính ngưỡng và rủi ro cache poisoning khi mở rộng.",
    field: "retrieval_rag",
    tags: ["rag", "caching", "gptcache"],
    chapterOrder: 6,
  },
  {
    KEY: "llamaindex",
    label: "Tự xây vs LlamaIndex / LangGraph / Haystack",
    question:
      "Tự viết pipeline từng mảnh như toà soạn đang làm khác LlamaIndex, LangGraph, Haystack ở chi phí vận hành và khả năng kiểm soát chỗ nào, và ở đâu ranh giới 'tự xây' không còn đáng nữa?",
    context:
      "Bài 'tự xây vs framework' nằm trong kế hoạch series gốc từ 16/11 nhưng chưa viết. Chương 0 cần mảnh này để hoàn thiện bức tranh tổng quan — mọi con số rút từ trải nghiệm vận hành thật của THE SOURCE.",
    field: "llm_agents",
    tags: ["rag", "frameworks", "llamaindex"],
    chapterOrder: 0,
  },
  {
    KEY: "knn-lm",
    label: "Kinh điển tiền hiện đại (Lewis 2020, REALM, FiD, RETRO, kNN-LM, REPLUG)",
    question:
      "Giai đoạn tiền hiện đại 2020–2022 — RAG của Lewis, REALM, FiD, RETRO, kNN-LM, REPLUG — đã đặt những viên gạch nào mà mọi hệ hiện đại vẫn xây trên, và ý tưởng nào của họ đã chết hợp pháp?",
    context:
      "Bài tổng quan ch0 mới kể tiến hoá bằng taxonomy; mảnh chiều sâu lịch sử chưa có. Cần cho 'bản đồ' có gốc: người đọc truy được tổ tiên của từng hệ hiện đại.",
    field: "retrieval_rag",
    tags: ["rag", "history", "retro"],
    chapterOrder: 0,
  },
  {
    KEY: "self-ask",
    label: "Self-Ask / ReAct trong retrieval",
    question:
      "Self-Ask tách câu hỏi thành câu con và ReAct xen hành động tìm kiếm vào giữa suy luận — hai cơ chế phân rã này khác IRCoT đã đề cập ở chỗ nào, và kiểu phân rã nào tự vẽ sai hướng nhanh hơn?",
    context:
      "Bài FLARE đã nhắc IRCoT; Self-Ask và ReAct là hai hệ phân rã gốc còn thiếu của chương multi-hop — nền của toàn bộ agentic RAG sau này (MegaRAG, Search-o1 đều kế thừa).",
    field: "llm_agents",
    tags: ["rag", "self-ask", "react"],
    chapterOrder: 6,
  },
]

async function call(method: "POST" | "PATCH", path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, j }
}

async function main() {
  // ── Lấy sách + chương qua API (không đụng DB trực tiếp) ──
  const booksRes = await fetch(`${API}/api/books`)
  const booksJson = (await booksRes.json()) as {
    books: { id: string; slug: string; chapters: { id: string; order: number; title: string }[] }[]
  }
  const book = booksJson.books.find((b) => b.slug === BOOK_SLUG)
  if (!book) throw new Error(`Không tìm thấy sách ${BOOK_SLUG}`)
  const chByOrder = new Map(book.chapters.map((c) => [c.order, c]))
  console.log(`Sách: ${BOOK_SLUG} (${book.id}) — ${book.chapters.length} chương`)
  for (const c of book.chapters) console.log(`  ch${c.order} | ${c.id.slice(0, 8)}… | ${c.title}`)

  // ── Idempotency: gom title mọi project hiện có (pending + active + archived) ──
  const projRes = await fetch(`${API}/api/projects`)
  const projJson = (await projRes.json()) as {
    pending: { title: string | null }[]
    active: { title: string | null }[]
    archived: { title: string | null }[]
  }
  const existing = new Set(
    [...projJson.pending, ...projJson.active, ...projJson.archived]
      .map((p) => (p.title ?? "").toLowerCase()),
  )
  console.log(`Charter hiện có (mọi trạng thái): ${existing.size} — quét khoá idempotency\n`)

  let created = 0
  let skipped = 0
  let failed = 0
  const results: { label: string; code: string | null; chapter: number }[] = []

  for (const s of SYSTEMS) {
    const key = s.KEY.toLowerCase()
    const dup = [...existing].some((t) => t.includes(key))
    if (dup) {
      console.log(`= ${s.label}: đã có charter — bỏ qua`)
      skipped++
      continue
    }
    // 1) Tạo ý tưởng (origin "tb", status "new")
    const r1 = await call("POST", "/api/ideas", {
      question: s.question,
      context: s.context,
      domain: "formal",
      field: s.field,
      tags: s.tags,
    })
    if (!r1.ok || !r1.j.id) {
      console.log(`✗ ${s.label}: POST /api/ideas lỗi ${r1.status}`, r1.j)
      failed++
      continue
    }
    // 2) "Đã thành đề tài" — sinh charter ở Cổng 1, gán sẵn vào sách
    const r2 = await call("PATCH", "/api/ideas", {
      id: r1.j.id as string,
      status: "converted",
      bookId: book.id,
    })
    if (!r2.ok || !r2.j.projectId) {
      console.log(`✗ ${s.label}: PATCH converted lỗi ${r2.status}`, r2.j)
      failed++
      continue
    }
    const projectId = r2.j.projectId as string
    const code = (r2.j.projectCode as string) ?? "?"
    // 3) Gán sẵn chương (bài sau này tự vào đúng chương khi duyệt Cổng 2)
    const ch = chByOrder.get(s.chapterOrder)
    const r3 = await call("POST", `/api/projects/${projectId}/book`, {
      bookId: book.id,
      chapterId: ch ? ch.id : null,
    })
    if (!r3.ok) {
      console.log(`! ${s.label} (${code}): gán chương lỗi ${r3.status}`, r3.j)
    }
    console.log(
      `+ ${code} | ch${s.chapterOrder}${ch ? ` (${ch.title.slice(0, 28)}…)` : " (!chưa gán)"} | ${s.label}`,
    )
    existing.add(s.question.toLowerCase()) // chống double nếu chạy lại trong cùng đợt
    results.push({ label: s.label, code, chapter: s.chapterOrder })
    created++
  }

  console.log(`\nTổng: tạo ${created} · bỏ qua ${skipped} · lỗi ${failed} / ${SYSTEMS.length}`)
  for (const r of results) console.log(`  ${r.code} | ch${r.chapter} | ${r.label}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
