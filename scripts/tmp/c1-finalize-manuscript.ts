// HOÀN TẤT BIÊN TẬP CHƯƠNG 1 "The RAG Evolution Map" (TB chỉ thị 09/12):
// 1) Đọc bản thảo hợp nhất (scripts/tmp/ch1-merged-draft.md) — trích dẫn viết dạng {{key}}
// 2) Đánh số trích dẫn THEO THỨ TỰ XUẤT HIỆN (số toàn sách), thay {{a, b}} → [n, m]
// 3) Lưu BookSection body:<chapterId> = nội dung chương hoàn chỉnh
// 4) Lưu BookSection references = NỘI DUNG ĐẦU của References Kết sách (29 nguồn
//    hợp nhất từ 5 bài — đã dedupe, kèm venue/năm/DOI)
// 5) Cập nhật 1 câu Preface cho khớp cấu trúc mới (trích dẫn gộp về References của sách)
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()
const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH1_ID = "e34477c1-4c33-474f-83f1-84854b8bf911" // The RAG Evolution Map

// ── 29 nguồn duy nhất của 5 bài chương 1 (đã hợp nhất dedupe theo DOI/tựa) ──
type Src = { title: string; venue: string; year: string; doi?: string }
const SOURCES: Record<string, Src> = {
  "survey-icei": { title: "A Survey of Knowledge Graph Enhanced Retrieval-Augmented Generation", venue: "IEEE Conference on Engineering Informatics (ICEI)", year: "2025", doi: "10.1109/ICEI68356.2025.11603750" },
  "graph-rag-j": { title: "Graph RAG: Enhancing Retrieval-Augmented Generation with Knowledge Graphs", venue: "Journal of Artificial Intelligence, Machine Learning and Data Science", year: "2025", doi: "10.51219/jaimld/sunil-karthik-kota/664" },
  "simple-effective": { title: "Simple Is Effective: The Roles of Graphs and Large Language Models in Knowledge-Graph-Based Retrieval-Augmented Generation", venue: "arXiv", year: "2024", doi: "10.48550/arXiv.2410.20724" },
  structugraph: { title: "StructuGraphRAG: Structured Document-Informed Knowledge Graphs for Retrieval-Augmented Generation", venue: "Proceedings of the AAAI Symposium Series", year: "2024", doi: "10.1609/aaaiss.v4i1.31798" },
  communitykg: { title: "CommunityKG-RAG: Leveraging Community Structures in Knowledge Graphs for Advanced Retrieval-Augmented Generation in Fact-Checking", venue: "arXiv", year: "2024", doi: "10.48550/arXiv.2408.08535" },
  "star-rag": { title: "STAR-RAG: Structure-Aware Graph Retrieval for Retrieval-Augmented Generation on Knowledge Graphs", venue: "Electronics", year: "2026", doi: "10.3390/electronics15225289" },
  "vectors-to-kg": { title: "From vectors to knowledge graphs: A comprehensive analysis of modern retrieval-augmented generation architectures", venue: "Computer Science Review", year: "2026", doi: "10.1016/j.cosrev.2026.100925" },
  "enterprise-kg": { title: "Knowledge graph-based retrieval-augmented generation on enterprise knowledge graphs", venue: "", year: "2026", doi: "10.18419/opus-18226" },
  simgrag: { title: "SimGRAG: Leveraging Similar Subgraphs for Knowledge Graphs Driven Retrieval-Augmented Generation", venue: "Findings of the Association for Computational Linguistics: ACL", year: "2025", doi: "10.18653/v1/2025.findings-acl.163" },
  tagrag: { title: "TagRAG: Tag-guided Hierarchical Knowledge Graph Retrieval-Augmented Generation", venue: "Findings of the Association for Computational Linguistics: ACL", year: "2026", doi: "10.18653/v1/2026.findings-acl.321" },
  "stepwise-contrastive": { title: "Stepwise Contrastive Reasoning for Retrieval-Augmented Generation over Knowledge Graphs", venue: "Proceedings of the AAAI Conference on Artificial Intelligence", year: "2026", doi: "10.1609/aaai.v40i18.38549" },
  tog2: { title: "Think-on-Graph 2.0: Deep and Faithful Large Language Model Reasoning with Knowledge-guided Retrieval Augmented Generation", venue: "arXiv", year: "2024", doi: "10.48550/arXiv.2407.10805" },
  truthfulrag: { title: "TruthfulRAG: Resolving Factual-level Conflicts in Retrieval-Augmented Generation with Knowledge Graphs", venue: "AAAI Conference on Artificial Intelligence", year: "2025", doi: "10.48550/arXiv.2511.10375" },
  trio: { title: "TRIO: Task Refinement with Individual Optimization for Retrieval-Augmented Generation", venue: "Hugging Face Papers", year: "2026" },
  mmrag: { title: "mmRAG: A Modular Benchmark for Retrieval-Augmented Generation over Text, Tables, and Knowledge Graphs", venue: "International Workshop on the Semantic Web", year: "2025", doi: "10.48550/arXiv.2505.11180" },
  "agentic-ai": { title: "Agentic Artificial Intelligence (AI): Architectures, Taxonomies, and Evaluation of Large Language Model Agents", venue: "arXiv", year: "2026", doi: "10.48550/arXiv.2601.12560" },
  "mkg-rag": { title: "mKG-RAG: Leveraging Multimodal Knowledge Graphs in Retrieval-Augmented Generation for Knowledge-intensive VQA", venue: "Annual International ACM SIGIR Conference", year: "2025", doi: "10.1145/3805712.3809680" },
  "domain-specific": { title: "Domain-Specific Retrieval-Augmented Generation Using Vector Stores, Knowledge Graphs, and Tensor Factorization", venue: "International Conference on Machine Learning and Applications", year: "2024", doi: "10.1109/ICMLA61862.2024.00258" },
  "intelligent-agents": { title: "Exploring Large Language Model-Based Intelligent Agents: Definitions, Methods, and Prospects", venue: "WIREs Data Mining and Knowledge Discovery", year: "2024", doi: "10.1002/widm.70111" },
  "self-learning": { title: "Incentivizing Self-Learning in Large Language Models via Reinforcement Learning", venue: "Hugging Face Papers", year: "2026" },
  "sparse-read": { title: "Read Less, Solve More: Token-Efficient Sparse Reading of External Content for AI Agents", venue: "Hugging Face Papers", year: "2026" },
  cobbleai: { title: "CobbleAI: course-grounded adaptive learning with local LLM inference, retrieval-augmented generation and automatically constructed knowledge graphs", venue: "Academia AI and Applications", year: "2026", doi: "10.20935/acadai8607" },
  memonce: { title: "MemOnce: A Scalable Memory Architecture for Large Language Models", venue: "arXiv", year: "2026" },
  "agentic-reasoning": { title: "A Survey of Agentic Reasoning for Large Language Models: Towards Recursively Self-Improving and Collective Agents", venue: "arXiv", year: "2026", doi: "10.48550/arXiv.2601.12538" },
  pilotrl: { title: "PilotRL: Training Language Model Agents via Global Planning-Guided Progressive Reinforcement Learning", venue: "arXiv", year: "2025", doi: "10.48550/arXiv.2508.00344" },
  "perceptual-ltm": { title: "Perceptual Generalization and Context in a Network Memory Inspired Long-Term Memory for Artificial Cognition", venue: "International Journal of Neural Systems", year: "2019", doi: "10.1142/s0129065718500533" },
  "modular-rag": { title: "Modular RAG: Transforming RAG Systems into LEGO-like Reconfigurable Frameworks", venue: "arXiv", year: "2024", doi: "10.48550/arXiv.2407.21059" },
  "temporal-causal": { title: "Respecting Temporal-Causal Consistency: Entity-Event Knowledge Graphs for Retrieval-Augmented Generation", venue: "Conference of the European Chapter of the Association for Computational Linguistics", year: "2025", doi: "10.48550/arXiv.2506.05939" },
  leaderboard: { title: "Beyond the Leaderboard: A Synthesis of Tool-Use, Planning, and Reasoning Failures in Large Language Model Agents", venue: "arXiv", year: "2026", doi: "10.48550/arXiv.2607.05775" },
}

// ── Câu Preface cần đổi cho khớp cấu trúc mới (trích dẫn gộp về References sách) ──
const PREFACE_OLD =
  "At the end of each piece you will find a *Sources Cited* list, kept deliberately explicit, with digital object identifiers wherever they exist, so that every claim in this book can be checked against its origin."
const PREFACE_NEW =
  "As each chapter is edited into a single continuous text, the citations from its source pieces are merged and renumbered, and resolved together in the book's References section at the back — kept deliberately explicit, with digital object identifiers wherever they exist, so that every claim in this book can be checked against its origin."

async function main() {
  const { readFileSync } = await import("node:fs")
  let draft = readFileSync("/home/z/my-project/the-source/scripts/tmp/ch1-merged-draft.md", "utf-8")

  // 1) Đánh số trích dẫn theo thứ tự xuất hiện: {{a, b}} → [n, m]
  const order: string[] = []
  const groups = [...draft.matchAll(/\{\{([^}]+)\}\}/g)]
  for (const g of groups) {
    for (const k of g[1].split(",").map((s) => s.trim()).filter(Boolean)) {
      if (!(k in SOURCES)) throw new Error(`Nguồn lạ trong draft: "${k}"`)
      if (!order.includes(k)) order.push(k)
    }
  }
  const num = new Map(order.map((k, i) => [k, i + 1]))
  draft = draft.replace(/\{\{([^}]+)\}\}/g, (_m, inner: string) => {
    const nums = inner.split(",").map((s) => s.trim()).filter(Boolean).map((k) => num.get(k))
    return `[${nums.join(", ")}]`
  })

  // 2) Lưu body chương 1
  const bodyKey = `body:${CH1_ID}`
  const bodyWordCount = (draft.trim().match(/\S+/g) || []).length
  await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK_ID, key: bodyKey } },
    create: { bookId: BOOK_ID, key: bodyKey, contentMd: draft.trim() },
    update: { contentMd: draft.trim() },
  })

  // 3) References Kết sách — nội dung ĐẦU (chương 1; các chương sau ghép tiếp)
  const refLines: string[] = []
  for (const k of order) {
    const s = SOURCES[k]
    const bits = [s.venue ? `${s.venue} (${s.year})` : `(${s.year})`]
    if (s.doi) bits.push(`DOI: ${s.doi}`)
    refLines.push(`[${num.get(k)}] ${s.title} — ${bits.join(". ")}.`)
  }
  const referencesMd = `## Chapter 1 — The RAG Evolution Map\n\n${refLines.join("\n")}\n`
  await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK_ID, key: "references" } },
    create: { bookId: BOOK_ID, key: "references", contentMd: referencesMd },
    update: { contentMd: referencesMd },
  })

  // 4) Cập nhật câu Preface (idempotent — đã đổi rồi thì bỏ qua)
  const pre = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK_ID, key: "preface" } } })
  if (!pre) throw new Error("Không tìm thấy BookSection preface")
  if (pre.contentMd.includes(PREFACE_OLD)) {
    await db.bookSection.update({
      where: { bookId_key: { bookId: BOOK_ID, key: "preface" } },
      data: { contentMd: pre.contentMd.replace(PREFACE_OLD, PREFACE_NEW) },
    })
    console.log("✓ Preface: đã cập nhật câu về Sources Cited → References toàn sách")
  } else if (pre.contentMd.includes(PREFACE_NEW)) {
    console.log("✓ Preface: câu đã cập nhật từ lần trước — bỏ qua (idempotent)")
  } else {
    throw new Error("Câu Preface không khớp bản cũ lẫn bản mới — kiểm tra tay")
  }

  // 5) In tổng kết
  console.log(`✓ Chương 1 body lưu: ${bodyWordCount.toLocaleString("vi-VN")} từ · ${groups.length} nhóm trích dẫn`)
  console.log(`✓ References: ${order.length} nguồn, đánh số [1]–[${order.length}] theo thứ tự xuất hiện`)
  console.log("\nThứ tự trích dẫn (key → số):")
  for (const k of order) console.log(`  [${num.get(k)}] ${k}`)
  console.log("\n--- 3 đoạn đầu bản thảo sau khi đánh số ---")
  console.log(draft.split("\n\n").slice(0, 2).join("\n\n").slice(0, 600))
}

main().catch((e: unknown) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
