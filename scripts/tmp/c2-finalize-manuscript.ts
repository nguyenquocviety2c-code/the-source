// HOÀN TẤT BIÊN TẬP CHƯƠNG 2 "Query Transformation — Fixing the Input" (TB chỉ thị 10/12):
// 1) Đọc bản thảo hợp nhất (scripts/tmp/ch2-merged-draft.md) — trích dẫn dạng {{key}}
// 2) Nguồn ĐÃ CÓ từ chương 1 giữ số cũ; nguồn MỚI đánh số tiếp theo toàn sách từ [32]
//    theo thứ tự xuất hiện → thay {{key}} → [n]
// 3) Lưu BookSection body:<ch2Id> = nội dung chương hoàn chỉnh
// 4) NỐI thêm vào References Kết sách: "## Chapter 2 …" + 14 nguồn mới [32]-[45]
//    (nguồn dùng lại của chương 1 đã có mục riêng dưới phần chương 1)
// 5) NỐI thêm vào Appendix Kết sách: phần chương 2 — annotated sources + datasets/metrics
import { PrismaClient } from "@prisma/client"
import { readFileSync, writeFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH2 = "a558759c-d86b-44e0-88d2-3e1d21184537" // Query Transformation — Fixing the Input

// ── Nguồn tái dùng chương 1 (giữ số mục References toàn sách) ──────────────
const REUSED: Record<string, number> = {
  "simple-effective": 3,
  structugraph: 4,
  communitykg: 5,
  simgrag: 9,
  tagrag: 10,
  truthfulrag: 13,
  trio: 14,
  "mkg-rag": 15,
  mmrag: 18,
  cobbleai: 22,
  "temporal-causal": 28,
  "kg-extended-qa": 30,
}

// ── 14 nguồn MỚI của chương 2 (số gán theo thứ tự xuất hiện, từ [32]) ──────
type Src = { key: string; title: string; venue: string; year: string; doi?: string }
const NEW: Src[] = [
  { key: "customer-service-qa", title: "Retrieval-Augmented Generation with Knowledge Graphs for Customer Service Question Answering", venue: "Annual International ACM SIGIR Conference on Research and Development in Information Retrieval", year: "2024", doi: "10.1145/3626772.3661370" },
  { key: "document-kg", title: "Document Knowledge Graph to Enhance Question Answering with Retrieval Augmented Generation", venue: "IEEE International Conference on Emerging Technologies and Factory Automation (ETFA)", year: "2024", doi: "10.1109/etfa61755.2024.10711054" },
  { key: "from-chat-to-act", title: "From chat to act: large language model agents and agentic AI as the next frontier of AI in rheumatology", venue: "EULAR rheumatology open", year: "2025", doi: "10.1016/j.ero.2025.06.012" },
  { key: "llm-agents-qa-survey", title: "A Survey of Large Language Model Agents for Question Answering", venue: "arXiv", year: "2025", doi: "10.48550/arXiv.2503.19213" },
  { key: "biomedicine-agents", title: "Large Language Model Agents for Biomedicine: A Comprehensive Review of Methods, Evaluations, Challenges, and Future Directions", venue: "Inf.", year: "2025", doi: "10.3390/info16100894" },
  { key: "FRAG", title: "FRAG: A Flexible Modular Framework for Retrieval-Augmented Generation based on Knowledge Graphs", venue: "Annual Meeting of the Association for Computational Linguistics", year: "2025", doi: "10.48550/arXiv.2501.09957" },
  { key: "ReCAP", title: "ReCAP: Recursive Context-Aware Reasoning and Planning for Large Language Model Agents", venue: "Neural Information Processing Systems", year: "2025", doi: "10.48550/arXiv.2510.23822" },
  { key: "kg-anchored-rag", title: "KG-Anchored RAG: Retrieval-Augmented Generation for Power System Professional Documents Integrating Topic Modeling and Knowledge Graphs", venue: "Electronics", year: "2026", doi: "10.3390/electronics15112362" },
  { key: "graph-retrieval-historical", title: "Research on Graph-Retrieval Augmented Generation Based on Historical Text Knowledge Graphs", venue: "arXiv", year: "2025", doi: "10.48550/arXiv.2506.15241" },
  { key: "ka-rag", title: "KA-RAG: Integrating Knowledge Graphs and Agentic Retrieval-Augmented Generation for an Intelligent Educational Question-Answering Model", venue: "Applied Sciences", year: "2025", doi: "10.3390/app152312547" },
  { key: "hybridrag", title: "HybridRAG: Integrating Knowledge Graphs and Vector Retrieval Augmented Generation for Efficient Information Extraction", venue: "International Conference on AI in Finance", year: "2024", doi: "10.1145/3677052.3698671" },
  { key: "iot-compliance", title: "Integrating Knowledge Graphs with Retrieval-Augmented Generation to Automate IoT Device Security Compliance", venue: "Intelligence and Security Informatics", year: "2025", doi: "10.1109/ISI65680.2025.11201135" },
  { key: "dialogue-benchmark", title: "Dialogue Benchmark Generation from Knowledge Graphs with Cost-Effective Retrieval-Augmented LLMs", venue: "Proceedings of the ACM on Management of Data", year: "2025", doi: "10.1145/3709681" },
  { key: "icecet", title: "Enhancing Retrieval Augmented Generation Systems with Knowledge Graphs", venue: "International Conference on Electrical, Computer and Energy Technologies (ICECET)", year: "2024", doi: "10.1109/icecet61485.2024.10698122" },
]

// ── Phần nối thêm Appendix chương 2 (annotated sources + datasets/metrics) ──
const APPENDIX_ADD = `## Chapter 2 — Query Transformation — Fixing the Input

This chapter followed the first intervention point in the pipeline — the query itself — through four moves: hypothetical-document generation, knowledge-graph rewriting, step-back abstraction, and decomposition. This appendix preserves the research foundation beneath that narrative: an annotated guide to the sources this chapter introduced into the book's bibliography, keyed to the numbered entries in the References section, followed by the datasets, metrics, and implementation parameters the underlying studies used. Sources this chapter shares with Chapter 1 are annotated there.

### Annotated sources

**[32] Retrieval-Augmented Generation with Knowledge Graphs for Customer Service Question Answering.** The customer-service study that anchors the chapter's semantic-gap argument. It shows how structured representations improve retrieval over flat text in technical-support corpora — the canonical case of users who do not speak the document collection's terminology — and provides the evidence that generated documents act as translators between the user's register and the corpus's.

**[33] Document Knowledge Graph to Enhance Question Answering with Retrieval Augmented Generation.** The document-side complement to the query-side argument: organising the corpus itself into document knowledge graphs improves question answering by representing the semantic relationships between queries and technical documents more faithfully than flat stores — and its expansion behaviour is also the evidence for the specificity-dilution breaking point, where generation widens a narrow question past the documents that would have matched it.

**[34] From chat to act: large language model agents and agentic AI as the next frontier of AI in rheumatology.** The temporal-failure citation of the chapter: a domain where clinical guidance shifts on schedule, static model knowledge demonstrably cannot serve questions whose answers change, and the literature says so plainly. It is the standing warning that generated documents describe the world as it was at the training cutoff.

**[35] A Survey of Large Language Model Agents for Question Answering.** The survey that frames the agent-side context: capabilities and limitations of LLM agents in question answering, the meta-knowledge boundary (content yes, corpus statistics no), and the conversational-context failures that one-shot expansion cannot serve. It also supplies the ambiguity argument — generated documents commit to one interpretation of an ambiguous question.

**[36] Large Language Model Agents for Biomedicine: A Comprehensive Review of Methods, Evaluations, Challenges, and Future Directions.** The biomedical agents review behind two breaking points: multi-step temporal reasoning (where embeddings lose the chronological structure that time-organised documents carry) and tool/external-data boundaries (where the model's internal representation does not contain the answer at all).

**[37] FRAG: A Flexible Modular Framework for Retrieval-Augmented Generation based on Knowledge Graphs.** The framework cited across three of the chapter's moves — graph traversal in rewriting, precision gains with coverage caveats, and the diminishing-returns curve for step-back depth — FRAG's modular design is the working evidence that graph-based query transformation is a composable, tunable component rather than a monolithic commitment.

**[38] ReCAP: Recursive Context-Aware Reasoning and Planning for Large Language Model Agents.** The context-drift citation: sequential retrieval dilutes the original goal through successive attempts, the drift persists regardless of model size (marking it structural, not a capacity problem), and recursive re-planning is the repair. The chapter's step-back section is built on this finding.

**[39] KG-Anchored RAG: Retrieval-Augmented Generation for Power System Professional Documents Integrating Topic Modeling and Knowledge Graphs.** The power-systems study that calibrates step-back depth by domain specificity: documents mixing tight technical specification with broad operational principle profit from intermediate abstraction — terminology preserved, wider principles connected — rather than maximal generality.

**[40] Research on Graph-Retrieval Augmented Generation Based on Historical Text Knowledge Graphs.** The historical-text study making the same demand in the temporal dimension: navigating time-structured knowledge requires retrieval depth that respects the chronology the question implies — the chapter's evidence that abstraction level is not one parameter but several, one per structure of the material.

**[41] KA-RAG: Integrating Knowledge Graphs and Agentic Retrieval-Augmented Generation for an Intelligent Educational Question-Answering Model.** The educational deployment behind the hallucination-suppression claim: grounding retrieval in conceptual relationships and established pedagogical frameworks — with conceptual consistency checked before integration — measurably raises answer accuracy. Step-back as quality control, not just context widening.

**[42] HybridRAG: Integrating Knowledge Graphs and Vector Retrieval Augmented Generation for Efficient Information Extraction.** The cost-discipline citation of the decomposition section: combining knowledge-graph and vector retrieval so each sub-query runs against the store it suits, executing only the sub-queries that promise value — the working template for the routing that keeps multi-query pipelines affordable.

**[43] Integrating Knowledge Graphs with Retrieval-Augmented Generation to Automate IoT Device Security Compliance.** The production pattern for decomposition outside the benchmark world: regulatory compliance decomposes long standards documents into checkable obligations and walks each against device evidence — monolithic retrieval fails not on accuracy but on tractability.

**[44] Dialogue Benchmark Generation from Knowledge Graphs with Cost-Effective Retrieval-Augmented LLMs.** The budget-decision citation: decomposition treated as an allocation problem, balancing retrieval spend against benchmark quality, with the cost-effectiveness frontier measured rather than assumed — the discipline the chapter argues every transformation pipeline needs.

**[45] Enhancing Retrieval Augmented Generation Systems with Knowledge Graphs.** The knowledge-graph-quality citation: enrichment techniques for domain-specific graphs improve rewriting in well-curated fields, while sparsely formalised domains fail — including the quieter risk that a biased graph rewrites with the bias intact, the standing caveat on structure-dependent transformation.

### Datasets and evaluation metrics

**Alignment measures (query rewriting).** The instrument panel for any transformation this book covers: semantic-similarity scores between original and rewritten queries, entity-preservation rates (which key concepts survived the rewrite), and relationship-accuracy metrics (whether the connections between entities were kept) — alongside precision@k over the retrieved results and multi-hop retrieval accuracy for compound questions.

**Query-type taxonomies.** The embedding-alignment studies classified queries by type — temporal, conceptual, ambiguous, highly specific — and measured per type: retrieval precision, recall, and F1; embedding-distance measures between query, generated document, and corpus documents; and multi-step reasoning task success rates. The classification is the design tool: it is how a routing layer decides which transformation a query deserves.

**Domain-specific corpora.** The step-back line evaluated on power-system professional documents, historical-text knowledge graphs, multimodal knowledge graphs, and educational question–answer pairs — with latency and resource-consumption metrics counted alongside accuracy, because abstraction that cannot meet its latency budget is not deployed.

**Decomposition cost accounting.** The decomposition studies measured the cost-benefit ratio directly: sub-query count against corpus size, latency and resource utilisation per strategy, temporal-causal consistency of retrieved material, and post-retrieval processing load — the ledger that shows total cost falling on complex questions even as the retrieval line rises.

**Implementation parameters.** Across the studies the decisive parameters were the abstraction depth chosen per query (non-linear in complexity, diminishing past roughly two levels), the graph-coverage of the domain (which bounds rewriting quality), the routing threshold between direct, transformed, and decomposed retrieval, and the representation strategy hybrid — direct query embeddings for temporal and meta queries, generated documents for conceptual and terminology-gap queries, both fused where the query type is mixed.
`

async function main() {
  let draft = readFileSync("/home/z/my-project/the-source/scripts/tmp/ch2-merged-draft.md", "utf-8")

  // 1) gán số: nguồn mới theo thứ tự xuất hiện từ [32]; nguồn cũ giữ số
  const assigned = new Map<string, number>()
  let next = 32
  const known = new Set([...Object.keys(REUSED), ...NEW.map((s) => s.key)])
  draft = draft.replace(/\{\{([^}]+)\}\}/g, (_m, group: string) => {
    const keys: string[] = group.split(",").map((k) => k.trim())
    const nums = keys.map((k) => {
      if (!known.has(k)) throw new Error(`Khóa trích dẫn lạ: "${k}"`)
      if (REUSED[k] !== undefined) return REUSED[k]
      if (!assigned.has(k)) assigned.set(k, next++)
      return assigned.get(k)!
    })
    return `[${nums.join(", ")}]`
  })
  if (/\{\{|\}\}/.test(draft)) throw new Error("Bản thảo còn chỗ giữ {{}} chưa thay")

  // 2) kiểm tra tính liên tục của khối số mới
  const newNums = [...assigned.values()].sort((a, b) => a - b)
  const expect = Array.from({ length: 14 }, (_, i) => 32 + i)
  if (JSON.stringify(newNums) !== JSON.stringify(expect)) {
    throw new Error(`Số nguồn mới sai liên tục: ${newNums.join(",")}`)
  }

  // 3) lưu body chương 2
  const bodySaved = await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK, key: `body:${CH2}` } },
    create: { bookId: BOOK, key: `body:${CH2}`, contentMd: draft },
    update: { contentMd: draft },
    select: { updatedAt: true },
  })
  console.log("body:ch2 saved,", (draft.match(/\S+/g) || []).length, "words")

  // 4) nối thêm phần References chương 2 (chỉ 14 nguồn mới; nguồn dùng lại đã
  //    nằm dưới phần chương 1 của References)
  const refsRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
  if (!refsRow) throw new Error("References section không tồn tại")
  if (refsRow.contentMd.includes("## Chapter 2")) throw new Error("References đã có chương 2")
  const refLines = NEW.map((s) => {
    const n = assigned.get(s.key)!
    const doiPart = s.doi ? ` DOI: ${s.doi}.` : ""
    return `[${n}] ${s.title} — ${s.venue} (${s.year}).${doiPart}`
  })
  const refsAdd = `\n\n## Chapter 2 — Query Transformation — Fixing the Input\n\n${refLines.join("\n\n")}\n`
  const refsNew = refsRow.contentMd.trimEnd() + refsAdd
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: refsNew } })
  console.log("references: +", NEW.length, "mới →", (refsNew.match(/\S+/g) || []).length, "từ")

  // 5) nối thêm phần Appendix chương 2
  const appxRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
  if (!appxRow) throw new Error("Appendix section không tồn tại")
  if (appxRow.contentMd.includes("## Chapter 2")) throw new Error("Appendix đã có chương 2")
  const appxNew = appxRow.contentMd.trimEnd() + "\n\n" + APPENDIX_ADD.trimEnd() + "\n"
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: appxNew } })
  console.log("appendix: +", (APPENDIX_ADD.match(/\S+/g) || []).length, "từ →", (appxNew.match(/\S+/g) || []).length, "từ")

  // 6) kiểm chứng lại từ DB
  const verify = await db.bookSection.findMany({ where: { bookId: BOOK }, select: { key: true, contentMd: true } })
  for (const v of verify) console.log("VERIFY", v.key, "→", (v.contentMd.match(/\S+/g) || []).length, "từ")
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
