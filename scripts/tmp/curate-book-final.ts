// CHỐT DANH SÁCH ĐỀ TÀI HOÀN THIỆN SÁCH "Bản đồ các hệ thống RAG hiện đại" (06/12/2026)
// TB chỉ thị: không đưa hết đề tài/ý tưởng vào sách — chỉ những gì thật sự cần thiết;
// Bảo mật RAG tách hẳn chương; lập file .md danh sách chốt; hoàn thiện mọi khía cạnh.
//
// Thực thi (đi qua API app — đúng nút TB bấm trong UI):
//   1. Snapshot 115 charter pending_gate1 thuộc sách (chạy TRƯỚC khi tạo mới)
//   2. POST   /api/books/{bookId}/chapters            → tạo chương 9 Bảo mật RAG
//   3. POST   /api/ideas                               → 2 ý tưởng bảo mật còn thiếu
//   4. PATCH  /api/ideas {status: converted, bookId}    → 10 ý tưởng → charter Cổng 1
//      (8 ý tạo đầu phiên: taxonomy, decision map, query decomposition, chunking,
//       calibration, regression, golden set, poisoning+injection + 2 ý bảo mật mới)
//   5. POST   /api/projects/{id}/book {bookId, chapterId} → gán chương 12 charter
//   6. POST   /api/projects/{id}/book {bookId: null}     → GỠ 113 charter dư khỏi sách
//      (giữ lại 2: IDEA-2026-11-75 adaptive depth ch6 · IDEA-2026-11-31 hallucination ch5)
//   7. PATCH  chapter ch2 (bỏ câu "Nhiều ý tưởng đang chờ" hết hiệu lực)
//   8. DB trực tiếp: subtitle/description sách (8→9 chương) + gán chương 2 bài chờ
//      Cổng 2 (RAGS-07 → ch5, RAGS-11 → ch3)
// Chạy: DATABASE_URL='...' bun scripts/tmp/curate-book-final.ts
import { db } from "../../src/lib/db"

const API = "http://localhost:3000"
const BOOK_SLUG = "ban-do-cac-he-thong-rag-hien-dai"

// 8 ý tưởng đã tạo đầu phiên (POST /api/ideas 06/12) — id từ lúc tạo
const EXISTING_IDEAS: { id: string; label: string; chapterOrder: number }[] = [
  { id: "9cac6a0b-bfef-480b-b2eb-dfe87a3c3cdc", label: "ch0 · Trục phân loại kiến trúc RAG (taxonomy/survey)", chapterOrder: 0 },
  { id: "85dc23a6-f9ae-425d-a5e8-7b5069ab1b0b", label: "ch0 · Bản đồ quyết định RAG vs fine-tune vs long-context", chapterOrder: 0 },
  { id: "2614e7df-8d82-4b73-b088-82be1bd78925", label: "ch1 · Query decomposition / multi-query", chapterOrder: 1 },
  { id: "5c004cb9-f509-4ba6-9bb1-55333229505d", label: "ch3 · So sánh chiến lược chunking", chapterOrder: 3 },
  { id: "cce5a7c5-ead8-40c5-92be-85c1a016ed0b", label: "ch5 · Hiệu chuẩn độ tin cậy + selective abstention", chapterOrder: 5 },
  { id: "6fd64678-bc2d-4f45-bf69-7fe0bc9c532a", label: "ch8 · Regression testing cho pipeline retrieval", chapterOrder: 8 },
  { id: "ff980e8c-ee90-4d52-baa9-f62e2d3ec9b3", label: "ch8 · Tự dựng golden set thực hành", chapterOrder: 8 },
  { id: "3ff5cca8-8c88-4ac8-8da9-4d3884bad5b6", label: "ch9 · Corpus poisoning + prompt injection", chapterOrder: 9 },
]

// 2 ý tưởng bảo mật còn thiếu cho chương 9 (TB: "bảo mật RAG đúng là lỗ hổng duy nhất,
// nên tách hẳn chương" — chương cần đủ 3 mảnh: tấn công kho, tấn công riêng tư, phòng thủ)
const NEW_IDEAS: {
  key: string
  label: string
  question: string
  context: string
  field: string
  tags: string[]
  chapterOrder: number
}[] = [
  {
    key: "membership inference",
    label: "ch9 · Rò rỉ riêng tư & suy luận thành viên",
    question:
      "Rò rỉ thông tin riêng tư và suy luận thành viên (membership inference) trên hệ thống RAG xảy ra qua cơ chế nào — truy vấn xoáy vào cá nhân cụ thể, tần suất nguồn lộ qua trích dẫn, hay mức ghi nhớ của mô hình sinh — và lớp ngăn nào (kiểm duyệt truy vấn, lấy mẫu nguồn, differential privacy ở chỉ số đánh giá) chặn được tới đâu?",
    context:
      "Chương Bảo mật RAG cần mảnh quyền riêng tư bên cạnh nhiễm độc kho: hệ RAG production đối diện cả tấn công chủ động lẫn rò rỉ thụ động qua chính đầu ra. Đối chiếu với nguyên tắc tối thiểu hoá dữ liệu và truy vết nguồn DOI của toà soạn.",
    field: "retrieval_rag",
    tags: ["privacy", "membership inference", "rag"],
    chapterOrder: 9,
  },
  {
    key: "chuỗi phòng thủ nhiều lớp",
    label: "ch9 · Chuỗi phòng thủ nhiều lớp & red-team",
    question:
      "Chuỗi phòng thủ nhiều lớp cho hệ RAG — kiểm duyệt nguồn lúc ingest, phân tách ngữ cảnh tài liệu khỏi chỉ thị hệ thống, bộ lọc đầu ra trước khi đăng — mỗi lớp chặn được loại tấn công nào (nhiễm độc kho, chèn lệnh, rò rỉ), và chuỗi này thêm bao nhiêu độ trễ và chi phí so với thiệt hại nó ngăn được?",
    context:
      "Mảnh đối chiếu production của chương Bảo mật RAG: đánh giá từng lớp phòng thủ bằng kịch bản red-team trước khi ra mắt — đối chiếu trực tiếp với luồng ingest + factcheck 2 tầng của toà soạn, cùng câu hỏi 'nên chặn ở tầng nào'.",
    field: "retrieval_rag",
    tags: ["defense layers", "red-team", "rag"],
    chapterOrder: 9,
  },
]

// 2 charter backlog GIỮ LẠI trong sách (lấp khía cạnh chương hứa mà chưa có bài)
const KEEP_CODES = new Set(["IDEA-2026-11-75", "IDEA-2026-11-31"]) // ch6 depth · ch5 hallucination
const KEEP_ASSIGN: Record<string, number> = { "IDEA-2026-11-75": 6, "IDEA-2026-11-31": 5 }

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, j }
}

async function main() {
  console.log("════ CHỐT DANH SÁCH ĐỀ TÀI SÁCH (06/12/2026) ════\n")

  // ── 0) Sách + chương + SNAPSHOT pending (trước khi tạo mới) ──
  const booksRes = await fetch(`${API}/api/books`)
  const booksJson = (await booksRes.json()) as {
    books: { id: string; slug: string; subtitle: string | null; chapters: { id: string; order: number; title: string }[] }[]
  }
  const book = booksJson.books.find((b) => b.slug === BOOK_SLUG)
  if (!book) throw new Error("Không tìm thấy sách")
  const chByOrder = new Map(book.chapters.map((c) => [c.order, c]))
  console.log(`Sách: ${book.id} · ${book.chapters.length} chương (orders ${book.chapters.map((c) => c.order).join(",")})`)

  const pendingSnapshot = await db.project.findMany({
    where: { bookId: book.id, status: "pending_gate1" },
    select: { id: true, code: true },
    orderBy: { code: "asc" },
  })
  console.log(`Snapshot charter pending thuộc sách: ${pendingSnapshot.length}`)

  // ── 1) Tạo chương 9 Bảo mật RAG ──
  let ch9 = book.chapters.find((c) => c.order === 9)
  if (ch9) {
    console.log(`= Chương 9 đã tồn tại: ${ch9.title} — bỏ qua tạo`)
  } else {
    const r = await call("POST", `/api/books/${book.id}/chapters`, {
      title: "Bảo mật RAG — phòng thủ kho tri thức",
      description:
        "Mặt bảo mật của hệ RAG production: nhiễm độc kho tri thức (corpus poisoning), lệnh chèn qua tài liệu truy xuất (indirect prompt injection), rò rỉ riêng tư và suy luận thành viên (membership inference), chuỗi phòng thủ nhiều lớp và cách red-team trước khi ra mắt. Mọi bài đối chiếu với luồng ingest + factcheck 2 tầng của toà soạn.",
    })
    if (!r.ok || !r.j.id) throw new Error(`Tạo chương 9 lỗi: ${r.status} ${JSON.stringify(r.j)}`)
    const created = await db.chapter.findUnique({ where: { id: r.j.id as string } })
    ch9 = { id: created!.id, order: created!.order, title: created!.title }
    console.log(`+ Chương ${ch9.order} "${ch9.title}" (id ${ch9.id.slice(0, 8)}…)`)
  }
  chByOrder.set(ch9.order, ch9)

  // ── 2) Tạo 2 ý tưởng bảo mật mới + đối chiếu idempotency (đã convert thì bỏ) ──
  const createdChars: { code: string; chapterOrder: number; label: string }[] = []
  for (const n of NEW_IDEAS) {
    const dup = await db.project.findFirst({ where: { title: { contains: n.key, mode: "insensitive" } } })
    if (dup) {
      console.log(`= ${n.label}: đã có charter ${dup.code} — bỏ qua`)
      continue
    }
    const r1 = await call("POST", "/api/ideas", {
      question: n.question,
      context: n.context,
      domain: "formal",
      field: n.field,
      tags: n.tags,
    })
    if (!r1.ok || !r1.j.id) throw new Error(`POST /api/ideas lỗi ${r1.status}`)
    const r2 = await call("PATCH", "/api/ideas", { id: r1.j.id, status: "converted", bookId: book.id })
    if (!r2.ok || !r2.j.projectId) throw new Error(`PATCH converted lỗi ${r2.status} ${JSON.stringify(r2.j)}`)
    const pid = r2.j.projectId as string
    const code = (r2.j.projectCode as string) ?? "?"
    const ch = chByOrder.get(n.chapterOrder)
    const r3 = await call("POST", `/api/projects/${pid}/book`, { bookId: book.id, chapterId: ch ? ch.id : null })
    if (!r3.ok) console.log(`! gán chương lỗi ${r3.status}`)
    console.log(`+ ${code} | ch${n.chapterOrder} | ${n.label}`)
    createdChars.push({ code, chapterOrder: n.chapterOrder, label: n.label })
  }

  // ── 3) Chuyển 8 ý tưởng đầu phiên thành charter + gán chương ──
  for (const e of EXISTING_IDEAS) {
    const idea = await db.idea.findUnique({ where: { id: e.id } })
    if (!idea) {
      console.log(`! Không tìm thấy ý tưởng ${e.id} (${e.label}) — kiểm tra tay`)
      continue
    }
    if (idea.status === "converted") {
      console.log(`= ${e.label}: đã chuyển (${idea.convertedProjectId?.slice(0, 8)}…) — bỏ qua`)
      if (idea.convertedProjectId) {
        const p = await db.project.findUnique({ where: { id: idea.convertedProjectId }, select: { code: true } })
        if (p) createdChars.push({ code: p.code, chapterOrder: e.chapterOrder, label: e.label })
      }
      continue
    }
    const r = await call("PATCH", "/api/ideas", { id: idea.id, status: "converted", bookId: book.id })
    if (!r.ok || !r.j.projectId) throw new Error(`Convert "${e.label}" lỗi ${r.status} ${JSON.stringify(r.j)}`)
    const pid = r.j.projectId as string
    const code = (r.j.projectCode as string) ?? "?"
    const ch = chByOrder.get(e.chapterOrder)
    const r3 = await call("POST", `/api/projects/${pid}/book`, { bookId: book.id, chapterId: ch ? ch.id : null })
    if (!r3.ok) console.log(`! gán chương lỗi ${r3.status}`)
    console.log(`+ ${code} | ch${e.chapterOrder} | ${e.label}`)
    createdChars.push({ code, chapterOrder: e.chapterOrder, label: e.label })
  }

  // ── 4) Gán chương cho 2 charter backlog giữ lại ──
  for (const code of KEEP_CODES) {
    const p = await db.project.findUnique({ where: { code }, select: { id: true, status: true, bookId: true } })
    if (!p || p.status !== "pending_gate1" || p.bookId !== book.id) {
      console.log(`! KEEP ${code}: trạng thái bất thường (status=${p?.status} book=${p?.bookId === book.id}) — kiểm tra tay`)
      continue
    }
    const ch = chByOrder.get(KEEP_ASSIGN[code]!)
    const r = await call("POST", `/api/projects/${p.id}/book`, { bookId: book.id, chapterId: ch ? ch.id : null })
    if (!r.ok) console.log(`! gán chương ${code} lỗi ${r.status}`)
    console.log(`= GIỮ ${code} → ch${KEEP_ASSIGN[code]} (${ch?.title.slice(0, 30)}…)`)
    createdChars.push({ code, chapterOrder: KEEP_ASSIGN[code]!, label: code === "IDEA-2026-11-75" ? "ch6 · Adaptive retrieval depth (backlog)" : "ch5 · Hallucination qua cấu trúc retrieval (backlog)" })
  }

  // ── 5) GỠ 113 charter dư khỏi sách (bookId null — vẫn chờ Cổng 1 như đề tài thường) ──
  const toDetach = pendingSnapshot.filter((p) => !KEEP_CODES.has(p.code))
  console.log(`\nGỡ ${toDetach.length}/${pendingSnapshot.length} charter khỏi sách (giữ ${KEEP_CODES.size} backlog + mới tạo ở trên)…`)
  let detached = 0
  for (const p of toDetach) {
    const r = await call("POST", `/api/projects/${p.id}/book`, { bookId: null, chapterId: null })
    if (r.ok) detached++
    else console.log(`! gỡ ${p.code} lỗi ${r.status}`)
  }
  console.log(`Đã gỡ ${detached}/${toDetach.length}`)

  // ── 6) Chương 2: bỏ câu mô tả hết hiệu lực "Nhiều ý tưởng đang chờ thuộc chương này" ──
  const ch2 = chByOrder.get(2)
  if (ch2) {
    const r = await call("PATCH", `/api/books/${book.id}/chapters/${ch2.id}`, {
      description:
        "RRF và họ rerank: gộp dense/sparse/multi-query bằng công thức 60 năm tuổi; rerankers, learning-to-rank, weighted RRF, cross-modal RRF, late fusion.",
    })
    console.log(`Chương 2 cập nhật mô tả: ${r.ok ? "OK" : `lỗi ${r.status}`}`)
  }

  // ── 7) Sách: subtitle + description (8 → 9 chương) — DB trực tiếp (không có API) ──
  await db.book.update({
    where: { id: book.id },
    data: {
      subtitle:
        "9 chương — từ naive RAG đến agentic và bảo mật: HyDE, RRF, Contextual Retrieval, RAPTOR, HippoRAG, Self-RAG, CRAG, Adaptive-RAG, FLARE, LongRAG, RAGAS, corpus poisoning…",
      description:
        "Cuốn sách gom toàn bộ bài viết về kiến trúc RAG của toà soạn thành bản đồ các hệ thống hiện đại, chia 9 chương chủ đề: bản đồ tiến hoá, biến đổi truy vấn, fusion & rerank, đơn vị retrieval & nhúng ngữ cảnh, cây tóm tắt & đồ thị tri thức, tự phản tư & sửa lỗi, router & agentic RAG, đo lường, bảo mật. Khuôn mỗi bài giữ nguyên: nguyên lý → hiện thực trong THE SOURCE → khi nào chọn; mọi chương đối chiếu hệ thống production. Danh sách đề tài hoàn thiện đã chốt 06/12/2026 (docs/RAG-BOOK-FINAL-PLAN.md): 52 bài nền đã đăng + 12 đề tài bổ sung chờ phê duyệt tại Cổng 1; khi hoàn tất sẽ bước vào giai đoạn biên tập.",
    },
  })
  console.log("Sách: subtitle + description cập nhật (9 chương, kèm bảo mật)")

  // ── 8) Gán chương 2 bài chờ Cổng 2 (RAGS-07 → ch5, RAGS-11 → ch3) ──
  const assigns = [
    { slug: "the-optimal-sequence-for-addressing-retrieval-failures-in-rag-systems", order: 5 }, // RAGS-07
    { slug: "chunk-based-vs-source-level-retrieval-in-long-document-processing-performance-im", order: 3 }, // RAGS-11
  ]
  for (const a of assigns) {
    const art = await db.article.findUnique({ where: { slug: a.slug }, select: { id: true, title: true, status: true } })
    if (!art || !["pending_gate2", "approved", "scheduled"].includes(art.status)) {
      console.log(`! Bài ${a.slug}: không tìm thấy/không ở trạng thái gán được (${art?.status ?? "404"})`)
      continue
    }
    const ch = chByOrder.get(a.order)
    await db.article.update({ where: { id: art.id }, data: { chapterId: ch ? ch.id : null, chapterOrder: null } })
    console.log(`Bài chờ Cổng 2 "${art.title.slice(0, 60)}…" → ch${a.order}`)
  }

  // ── 9) Bản tóm tắt cho file .md ──
  console.log("\n──── TỔNG KẾT (cho docs/RAG-BOOK-FINAL-PLAN.md) ────")
  for (const c of createdChars) console.log(`${c.code} | ch${c.chapterOrder} | ${c.label}`)
  const finalPending = await db.project.findMany({
    where: { bookId: book.id, status: "pending_gate1" },
    select: { code: true, chapterId: true },
    orderBy: { code: "asc" },
  })
  const finalChapters = await db.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } })
  console.log(`\nSách giờ: ${finalChapters.length} chương · charter pending_gate1 = ${finalPending.length}`)
  for (const c of finalChapters) console.log(`  ch${c.order} ${c.title}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
