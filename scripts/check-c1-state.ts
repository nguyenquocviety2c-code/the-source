// ĐỌC trạng thái 8 charter hệ C1 + bài pending_gate2 (read-only, không ghi DB)
// Chạy: (unset DATABASE_URL; bun scripts/check-c1-state.ts)
import { db } from "../src/lib/db"

const C1_CODES = [
  "IDEA-2026-11-126", // GraphRAG (kiến trúc)
  "IDEA-2026-11-127", // LightRAG
  "IDEA-2026-11-128", // LazyGraphRAG
  "IDEA-2026-11-129", // ColBERT / late interaction
  "IDEA-2026-11-130", // Late chunking
  "IDEA-2026-11-131", // MemGPT/Letta, Mem0, Zep/Graphiti
  "IDEA-2026-11-132", // Self-Route
  "IDEA-2026-11-147", // RAGAS / ARES / TruLens
]

console.log("== 8 CHARTER HỆ C1 ==")
for (const code of C1_CODES) {
  const p = await db.project.findUnique({
    where: { code },
    select: {
      id: true,
      code: true,
      title: true,
      status: true,
      productType: true,
      llmBudget: true,
      llmUsed: true,
      bookId: true,
      chapter: { select: { id: true, title: true, order: true } },
    },
  })
  if (!p) {
    console.log(`✗ ${code}: KHÔNG TÌM THẤY`)
    continue
  }
  const gate1 = await db.gateDecision.findFirst({
    where: { gate: 1, entityId: p.id },
    orderBy: { createdAt: "desc" },
    select: { decision: true, decidedAt: true },
  })
  const arts = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { id: true, status: true, title: true, wordCount: true },
  })
  console.log(
    `· ${p.code} | ${p.status} | gate1=${gate1?.decision ?? "-"} @ ${gate1?.decidedAt?.toISOString().slice(0, 16) ?? "-"} | ch.${p.chapter?.order ?? "?"} ${p.chapter?.title?.slice(0, 40) ?? ""} | budget ${p.llmUsed}/${p.llmBudget} | bài: ${arts.map((a) => `${a.status}(${a.wordCount ?? "?"}w)`).join(", ") || "chưa có"}`,
  )
  console.log(`  ${p.title?.slice(0, 100) ?? "(không tiêu đề)"}`)
}

console.log("\n== BÀI PENDING_GATE2 (chờ TB duyệt tại Cổng 2) ==")
const gate2 = await db.article.findMany({
  where: { status: "pending_gate2", parentArticleId: null },
  select: { id: true, title: true, slug: true, updatedAt: true, project: { select: { code: true } } },
  orderBy: { updatedAt: "asc" },
})
for (const a of gate2) {
  console.log(`· [${a.project?.code ?? "-"}] ${a.title.slice(0, 80)} (cập nhật ${a.updatedAt.toISOString().slice(0, 16)})`)
}
console.log(`Tổng: ${gate2.length} bài EN pending_gate2`)

console.log("\n== BẢN VI pending_gate2 ==")
const gate2vi = await db.article.findMany({
  where: { status: "pending_gate2", parentArticleId: { not: null } },
  select: { id: true, titleVi: true, title: true, updatedAt: true },
})
for (const a of gate2vi) {
  console.log(`· VI: ${(a.titleVi ?? a.title).slice(0, 70)}`)
}

process.exit(0)
