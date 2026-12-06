// ĐỐI CHIẾU KHÍA CẠNH CÒN TRỐNG — từng chương sách vs:
//   (a) 115 charters chờ Cổng 1 thuộc sách
//   (b) 288 ý tưởng đang mở ở module Ý tưởng
// Mỗi khía cạnh = mục "đón thêm" trong description chương + mảng RAG hiện đại
import { db } from "../../src/lib/db"

// Khía cạnh cần kiểm tra — theo chương
const GAPS: { ch: string; aspect: string; kws: string[] }[] = [
  // ch0 — mục "đón thêm": bài tổng quan, phân loại, khảo sát tiến hoá
  { ch: "ch0", aspect: "Tổng quan/phân loại kiến trúc RAG (survey, taxonomy)", kws: ["survey", "taxonom", "phân loại", "tổng quan", "tiến hoá", "evolution", "lịch sử", "roadmap"] },
  { ch: "ch0", aspect: "Lòng tin sinh thái RAG — khi nào dùng hệ nào (decision map)", kws: ["landscape", "sinh thái", "decision map", "so sánh các hệ", "khi nào chọn"] },
  // ch1 — query decomposition còn trống (step-back & rewriting đã có bài đăng)
  { ch: "ch1", aspect: "Query decomposition / multi-query / sub-question", kws: ["decomposition", "decompose", "sub-question", "multi-query", "phân rã", "chia nhỏ câu hỏi"] },
  // ch3 — mục "đón thêm": chunking strategies
  { ch: "ch3", aspect: "So sánh chiến lược chunking (semantic/fixed/recursive)", kws: ["chunking strateg", "chiến lược chunk", "semantic chunk", "recursive chunk", "so sánh chunk"] },
  // ch5 — mục "đón thêm": confidence calibration & hallucination detection
  { ch: "ch5", aspect: "Confidence calibration cho retrieval/generation", kws: ["calibration", "confidence", "độ tự tin", "hiệu chuẩn"] },
  { ch: "ch5", aspect: "Hallucination detection trong RAG", kws: ["hallucination", "ảo giác", "giả tạo", "fabricat"] },
  // ch6 — mục "đón thêm": multi-hop, adaptive depth
  { ch: "ch6", aspect: "Multi-hop reasoning retrieval", kws: ["multi-hop", "nhiều bước nhảy", "hop"] },
  { ch: "ch6", aspect: "Adaptive retrieval depth (độ sâu thích ứng)", kws: ["adaptive depth", "độ sâu", "depth"] },
  // ch8 — mục "đón thêm": metrics, eval frameworks, regression testing
  { ch: "ch8", aspect: "ARES/eval framework tự động", kws: ["ares", "eval framework", "khung đánh giá", "autoeval"] },
  { ch: "ch8", aspect: "Regression testing cho retrieval/pipeline", kws: ["regression", "hồi quy", "ci/cd", "continuous eval"] },
  { ch: "ch8", aspect: "Golden set tự dựng thực hành", kws: ["golden set", "golden", "tập vàng"] },
  // SÁCH-LEVEL — mảng RAG hiện đại chưa có chương/đề bài nào chờ
  { ch: "SÁCH", aspect: "Embedding model selection/fine-tune (BGE/E5/GTE)", kws: ["bge", "e5", "gte", "embedding model", "finetune embedding", "tinh chỉnh embedding", "contrastive pretrain"] },
  { ch: "SÁCH", aspect: "Sparse retrieval học được (SPLADE)", kws: ["splade", "sparse retrieval", "learned sparse", "bm25"] },
  { ch: "SÁCH", aspect: "Vector index & ANN (HNSW/IVF/quantization)", kws: ["hnsw", "ann", "ivf", "quantization", "product quant", "vector index", "disk-based"] },
  { ch: "SÁCH", aspect: "Bảo mật RAG: poisoning/prompt injection/membership", kws: ["poison", "injection", "adversar", "nhiễm độc", "tấn công", "privacy", "membership inference"] },
  { ch: "SÁCH", aspect: "Fine-tuning vs RAG trade-off (RAFT...)", kws: ["raft", "fine-tune", "tinh chỉnh mô hình", "domain adaptation", "knowledge distill"] },
]

async function main() {
  const book = await db.book.findFirst({ where: { slug: "ban-do-cac-he-thong-rag-hien-dai" } })
  if (!book) return

  const pending = await db.project.findMany({
    where: { bookId: book.id, status: "pending_gate1" },
    select: { code: true, title: true, researchQuestions: true },
  })
  console.log(`Charters chờ Cổng 1 (sách): ${pending.length}`)

  const ideas = await db.idea.findMany({
    where: { status: { in: ["new", "exploring"] } },
    select: { question: true, tags: true, field: true, status: true, id: true },
  })
  // chỉ ý tưởng RAG/LLM liên quan
  const ragIdeas = ideas.filter((i) => {
    const t = ((i.tags as string[]) ?? []).join(" ").toLowerCase()
    const q = i.question.toLowerCase()
    return t.includes("rag") || q.includes("rag") || q.includes("retriev") || q.includes("chunk") || q.includes("rerank") || q.includes("embedding") || q.includes("vector") || q.includes("llm") || q.includes("agent") || q.includes("graph") || q.includes("knowledge")
  })
  console.log(`Ý tưởng đang mở (RAG/LLM lọc): ${ragIdeas.length}\n`)

  for (const g of GAPS) {
    // charters chờ Cổng 1 khớp
    const hitPending = pending.filter((p) => {
      const q = (((p.researchQuestions as { q: string }[]) ?? []).map((r) => r.q).join(" ") + " " + (p.title ?? "")).toLowerCase()
      return g.kws.some((k) => q.includes(k))
    })
    // ý tưởng mở khớp
    const hitIdeas = ragIdeas.filter((i) => {
      const q = (i.question + " " + ((i.tags as string[]) ?? []).join(" ")).toLowerCase()
      return g.kws.some((k) => q.includes(k))
    })
    const flag = hitPending.length > 0 ? "CỔNG1-CÓ" : "TRỐNG"
    console.log(`[${flag}] ${g.ch} · ${g.aspect}`)
    if (hitPending.length > 0) console.log(`    Cổng1 (${hitPending.length}): ${hitPending.slice(0, 4).map((p) => p.code).join(", ")}${hitPending.length > 4 ? "…" : ""}`)
    if (hitIdeas.length > 0) console.log(`    Ý tưởng (${hitIdeas.length}): ${hitIdeas.slice(0, 3).map((i) => i.question.slice(0, 70)).join(" ; ")}`)
    if (hitPending.length === 0 && hitIdeas.length === 0) console.log("    → KHÔNG có gì khớp ở cả Cổng 1 lẫn Ý tưởng")
  }

  console.log("\n════ HẾT ════")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
