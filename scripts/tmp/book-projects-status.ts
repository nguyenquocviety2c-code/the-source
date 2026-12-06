// ĐIỀU TRA BỔ SUNG — phân bổ đề tài theo chương + trạng thái:
// · 166 đề tài sách: status, chapterId gán sẵn
// · Charters chờ Cổng 1 → theo chương nào (khi có chapterId) hoặc theo từ khoá
// · Phân bố câu hỏi chờ duyệt theo 8 chủ đề chương
import { db } from "../../src/lib/db"

const CHAPTER_KEYWORDS: Record<string, string[]> = {
  ch0: ["evolution", "tiến hoá", "phân loại", "khảo sát", "survey", "taxonom", "modular rag", "naive rag", "lịch sử"],
  ch1: ["query", "truy vấn", "hyde", "decomposition", "step-back", "rewrite", "viết lại", "query2doc", "biến đổi"],
  ch2: ["rrf", "fusion", "rerank", "reranking", "colbert", "late interaction", "hybrid search", "learning to rank", "listwise"],
  ch3: ["chunk", "phân đoạn", "contextual retrieval", "retrieval unit", "document-level", "proposition", "colpali", "colqwen", "late chunking", "longrag", "memorag", "đơn vị"],
  ch4: ["graphrag", "knowledge graph", "raptor", "hipporag", "lightrag", "lazygraphrag", "leiden", "community", "summary tree", "tóm tắt cây", "graph", "đồ thị", "pagerank", "memory system", "memgpt", "mem0", "zep", "sirerag"],
  ch5: ["self-rag", "reflection token", "crag", "corrective", "truthfulrag", "hallucination", "ảo giác", "confidence", "calibration", "sửa lỗi", "distractor", "speculative rag"],
  ch6: ["router", "routing", "adaptive-rag", "flare", "ircot", "agentic", "agent", "deep research", "multi-hop", "self-ask", "react", "search-o1", "dragin", "structrag", "self-route", "sparse reading", "semantic caching", "cache"],
  ch8: ["ragas", "ares", "evaluat", "đánh giá", "đo lường", "golden set", "llm-as-judge", "metric", "judge", "dspy", "benchmark"],
}

function classify(q: string): string[] {
  const ql = q.toLowerCase()
  const hits: string[] = []
  for (const [ch, kws] of Object.entries(CHAPTER_KEYWORDS)) {
    if (kws.some((k) => ql.includes(k))) hits.push(ch)
  }
  return hits
}

async function main() {
  const book = await db.book.findFirst({ where: { slug: "ban-do-cac-he-thong-rag-hien-dai" } })
  if (!book) return console.log("Không tìm thấy sách")

  const chapters = await db.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } })
  console.log("Chương (order):", chapters.map((c) => `${c.order}:${c.title}`).join(" || "))

  const projects = await db.project.findMany({
    where: { bookId: book.id },
    orderBy: { code: "asc" },
    select: { id: true, code: true, status: true, chapterId: true, title: true, researchQuestions: true },
  })
  console.log(`Tổng đề tài sách: ${projects.length}`)

  // Phân bố trạng thái
  const byStatus = new Map<string, number>()
  for (const p of projects) byStatus.set(p.status, (byStatus.get(p.status) ?? 0) + 1)
  console.log("\nPhân bố trạng thái:", [...byStatus.entries()].map(([k, v]) => `${k}=${v}`).join(", "))

  // chapterId gán sẵn
  const chMap = new Map(chapters.map((c) => [c.id, `ch${c.order} ${c.title}`]))
  const withCh = projects.filter((p) => p.chapterId)
  const chCount = new Map<string, number>()
  for (const p of withCh) {
    const label = chMap.get(p.chapterId!) ?? "ngoài sách?"
    chCount.set(label, (chCount.get(label) ?? 0) + 1)
  }
  console.log(`\nĐề tài có chapterId gắn sẵn: ${withCh.length}`)
  for (const [k, v] of chCount) console.log(`  ${k}: ${v}`)

  // Charters CHỜ CỔNG 1 thuộc sách → phân loại theo chương
  const pending = projects.filter((p) => p.status === "pending_gate1")
  console.log(`\n── CHARTERS CHỜ CỔNG 1 THUỘC SÁCH: ${pending.length} — phân theo chủ đề chương ──`)
  const buckets = new Map<string, string[]>()
  const unclassified: string[] = []
  for (const p of pending) {
    const q = ((p.researchQuestions as { q: string }[]) ?? []).map((r) => r.q).join(" | ") || p.title || ""
    const cls = classify(q)
    const key = cls.length > 0 ? cls.join("+") : "?"
    if (key === "?") unclassified.push(`${p.code} ${q.slice(0, 100)}`)
    for (const c of cls.length > 0 ? cls : ["?"]) {
      const arr = buckets.get(c) ?? []
      arr.push(`${p.code}`)
      buckets.set(c, arr)
    }
  }
  for (const ch of Object.keys(CHAPTER_KEYWORDS)) {
    console.log(`  ${ch}: ${buckets.get(ch)?.length ?? 0} đề tài chờ duyệt`)
  }
  console.log(`  ?: ${buckets.get("?")?.length ?? 0} (không khớp từ khoá chương)`)
  if (unclassified.length > 0) {
    console.log("\n  Ví dụ 15 đề tài chưa khớp:")
    for (const u of unclassified.slice(0, 15)) console.log(`    · ${u}`)
  }

  console.log("\n════ HẾT ════")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
