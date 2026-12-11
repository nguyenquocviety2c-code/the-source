// HOÀN TẤT BIÊN TẬP ĐỢT 2 CHƯƠNG 3 "Fusion & Rerank — Merging Retrieval Streams" (TB chỉ thị 11/12):
// 1) Đọc bản thảo hợp nhất đợt 1 (scripts/tmp/ch3-merged-draft.md) — trích dẫn dạng {{key}}
// 2) Gộp trích dẫn liền kề "{{a}} {{b}}" → "{{a, b}}" theo quy ước sách ([n, n], giữ thứ tự xuất hiện)
// 3) Nguồn ĐÃ CÓ từ chương 1/2 giữ số cũ; nguồn MỚI đánh số tiếp theo toàn sách từ [55]
//    theo thứ tự xuất hiện → thay {{key}} → [n]
// 4) Lưu BookSection body:<ch3Id> = nội dung chương hoàn chỉnh
// 5) NỐI thêm vào References Kết sách: "## Chapter 3 …" + 26 nguồn mới [55]-[80]
//    (nguồn dùng lại của chương 1/2 đã có mục riêng trong References)
// 6) NỐI thêm vào Appendix Kết sách: khối chương 3 (scripts/tmp/c3-appendix-block.md)
import { PrismaClient } from "@prisma/client"
import { readFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0" // Fusion & Rerank — Merging Retrieval Streams

// ── 14 nguồn tái dùng từ chương 1/2 (giữ số mục References toàn sách, đã đối chiếu) ──
const REUSED: Record<string, number> = {
  "simple-effective": 3,
  communitykg: 5,
  "enterprise-kg": 8,
  "domain-specific-tf": 17,
  tagrag: 10,
  "tog-2": 12,
  "mkg-rag": 15,
  mmrag: 18,
  cobbleai: 22,
  "temporal-causal": 28,
  "beyond-leaderboard": 29,
  hybridrag: 43,
  "iot-compliance": 44,
  pseudoact: 49,
}

// ── 26 nguồn MỚI của chương 3 (theo thứ tự xuất hiện → [55]…[80]) ──────────────
type Src = { key: string; title: string; venue: string; year: string; doi?: string }
const NEW: Src[] = [
  { key: "rrf-ukr", title: "МОДИФІКАЦІЯ МЕТОДУ RECIPROCAL RANK FUSION ДЛЯ ПОЛІПШЕННЯ РЕЗУЛЬТАТІВ ГІБРИДНОГО ПОШУКУ У ІНФОРМАЦІЙНИХ СИСТЕМАХ З ВЕКТОРНИМИ БАЗАМИ ДАНИХ", venue: "Information Technology and Society", year: "2025", doi: "10.32689/maup.it.2025.2.2" },
  { key: "rank-fusion-distributions", title: "A rank fusion approach based on score distributions for prioritizing relevance assessments in information retrieval evaluation", venue: "Information Fusion", year: "2018", doi: "10.1016/j.inffus.2017.04.001" },
  { key: "clinical-sparse-dense", title: "Sparse-Dense Fusion with Reciprocal Rank Fusion for Hallucination-Mitigated Clinical Knowledge Retrieval", venue: "International Journal of Drug Delivery Technology", year: "2026", doi: "10.25258/ijddt.16.59s.94" },
  { key: "cancer-centrality", title: "Abstract A022: Agentic AI–Driven Knowledge Graph Centrality with Reciprocal Rank Fusion for Interactive Discovery of Cancer Driver Genes and Pathways", venue: "Clinical Cancer Research", year: "2026", doi: "10.1158/1557-3265.d32026-a022" },
  { key: "de-tardis", title: "De-TarDis: Decoy-Target Discovery Database Integrating Off-Targets, Promiscuity, Adverse/Side-Effects, and Screening Panels via Reciprocal Rank Fusion for Safety Assessment", venue: "International Journal of Advances in Engineering and Pure Sciences", year: "2026", doi: "10.7240/jeps.1834505" },
  { key: "shoeprint", title: "Rank Fusion-Based Crime Scene Shoeprint Image Retrieval", venue: "IEEE Access", year: "2025", doi: "10.1109/access.2025.3557609" },
  { key: "talk2doc", title: "Talk2Doc: A Patient Q&A system using Retrieval-Augmented Generation with Weighted Knowledge Graphs and LLMs", venue: "The 2025 Twenty-First International Conference on Intelligent Computing (ICIC), Poster Volume IV", year: "2025", doi: "10.65286/icic.v21i4.47743" },
  { key: "ayurvedic", title: "Retrieval-Augmented Generation and Knowledge Graphs for Intelligent Ayurvedic Chatbots", venue: "International Conference on Smart and Intelligent Systems (SISCON)", year: "2025", doi: "10.1109/siscon66686.2025.11409308" },
  { key: "trirag", title: "Extending TriRAG for Advancing Retrieval-Augmented Generation Method with Triple-based Knowledge Graphs for Improved Question Answering", venue: "International Journal of Semantic Computing", year: "2025", doi: "10.1142/s1793351x25450023" },
  { key: "fmea-kg", title: "Knowledge graph enhanced retrieval-augmented generation for failure mode and effects analysis", venue: "Journal of Industrial Information Integration", year: "2025", doi: "10.1016/j.jii.2025.100807" },
  { key: "skinmind", title: "SkinMind: Equipping Agentic RAG with Human-Inspired Graph Probing for Reliable Dermatology AI", venue: "Hugging Face Papers", year: "2026" },
  { key: "wrrf-recommender", title: "A Study of the Impact of the Weighted Reciprocal Rank Fusion Method on the Quality of Recommender Systems", venue: "Наука і техніка сьогодні", year: "2026", doi: "10.52058/2786-6025-2026-3(57)-1865-1879" },
  { key: "tutoring-mkg", title: "Research on an intelligent tutoring system based on automatic construction of multimodal knowledge graphs and retrieval-augmented generation", venue: "Frontiers in Computer Science", year: "2026", doi: "10.3389/fcomp.2026.1777749" },
  { key: "graphs-llms-agents", title: "Integrating graphs, large language models, and agents: Reasoning and retrieval", venue: "Information Fusion", year: "2027", doi: "10.1016/j.inffus.2026.104586" },
  { key: "conscious-mind", title: "Probing the \"Conscious\" Mind: Selective Access and Global Workspace in Vision-Language Models", venue: "arXiv", year: "2026" },
  { key: "hybrid-regional", title: "Evaluasi Hybrid Retrieval Berbasis Reciprocal Rank Fusion untuk Pencarian Informasi pada Dokumen Peraturan Daerah", venue: "Prosiding Seminar Nasional Informatika Bela Negara", year: "2026", doi: "10.33005/santika.v6i1.1233" },
  { key: "bm25-e5-rrf", title: "Comparing BM25, Multilingual-E5, and Reciprocal Rank Fusion for Retrieval-Augmented Generation", venue: "Journal of Applied Informatics and Computing", year: "2026", doi: "10.30871/jaic.v10i5.14174" },
  { key: "bias-unfairness", title: "Bias and Unfairness in Machine Learning Models: A Systematic Review on Datasets, Tools, Fairness Metrics, and Identification and Mitigation Methods", venue: "Big Data and Cognitive Computing", year: "2023", doi: "10.3390/bdcc7010015" },
  { key: "ai-governance", title: "AI governance: a systematic literature review", venue: "AI and Ethics", year: "2025", doi: "10.1007/s43681-024-00653-w" },
  { key: "doc-graphrag", title: "Document GraphRAG: Knowledge Graph Enhanced Retrieval Augmented Generation for Document Question Answering Within the Manufacturing Domain", venue: "Electronics", year: "2025", doi: "10.3390/electronics14112102" },
  { key: "tor-rag", title: "ToR-RAG: A Tree-of-Retrieval-based Retrieval-Augmented Generation for Complex Question Processing", venue: "Journal of the Korea Society of Computer and Information", year: "2025", doi: "10.9708/jksci.2025.30.10.023" },
  { key: "hive-mem", title: "HiVe-Mem: Interleaving Horizontal Memory Expansion and Vertical Evidence Composition for Multimodal Agents", venue: "Hugging Face Papers", year: "2026" },
  { key: "memfolder", title: "MemFolder: Structure-Guided Memory Folding for Efficient Agent Memory Management", venue: "arXiv", year: "2026" },
  { key: "minimax", title: "MiniMax-01: Scaling Foundation Models with Lightning Attention", venue: "arXiv", year: "2025", doi: "10.48550/arxiv.2501.08313" },
  { key: "schema-matching", title: "Knowledge Graph-based Retrieval-Augmented Generation for Schema Matching", venue: "Hugging Face Papers", year: "2026" },
  { key: "infrarsi", title: "InfraRSI: Harnessing Recursive Self-Improvement for Training Infrastructure", venue: "Hugging Face Papers", year: "2026" },
]

const APPENDIX_ADD = readFileSync("scripts/tmp/c3-appendix-block.md", "utf-8")

async function main() {
  let draft = readFileSync("scripts/tmp/ch3-merged-draft.md", "utf-8")

  // 1) gộp trích dẫn liền kề "{{a}} {{b}}" → "{{a, b}}" (quy ước [n, n], lặp cho chuỗi ≥3)
  let merged = 0
  for (;;) {
    const next = draft.replace(/\{\{([^}]+)\}\}\s*\{\{([^}]+)\}\}/g, (_m, a: string, b: string) => `{{${a}, ${b}}}`)
    if (next === draft) break
    merged += 1
    draft = next
  }
  console.log("gộp trích dẫn liền kề: hệt", merged, "vòng")

  // 2) gán số: nguồn mới theo thứ tự xuất hiện từ [55]; nguồn cũ giữ số
  const assigned = new Map<string, number>()
  let next = 55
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

  // 3) kiểm tra tính liên tục của khối số mới [55]-[80] và đủ 26 nguồn được trích
  const newNums = [...assigned.values()].sort((a, b) => a - b)
  const expect = Array.from({ length: 26 }, (_, i) => 55 + i)
  if (JSON.stringify(newNums) !== JSON.stringify(expect)) {
    throw new Error(`Số nguồn mới sai liên tục: ${newNums.join(",")}`)
  }
  for (const s of NEW) {
    if (!assigned.has(s.key)) throw new Error(`Nguồn mới "${s.key}" không được trích trong bản thảo`)
  }
  const bodyWords = (draft.trim().match(/\S+/g) || []).length
  const commaGroups = (draft.match(/\[\d+(?:, \d+)+\]/g) || []).length
  console.log(`body hoàn chỉnh: ${bodyWords} từ | nhóm [n, n]: ${commaGroups} | nguồn mới: ${assigned.size}`)

  // 4) lưu body chương 3
  const bodyRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } } })
  if (bodyRow && (bodyRow.contentMd || "").trim()) console.log("LƯU Ý: body:ch3 đã có nội dung — ghi đè bằng bản mới")
  await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } },
    create: { bookId: BOOK, key: `body:${CH3}`, contentMd: draft },
    update: { contentMd: draft },
    select: { updatedAt: true },
  })
  console.log("body:ch3 saved")

  // 5) nối thêm phần References chương 3 (26 nguồn mới; nguồn tái dùng đã có mục riêng)
  const refsRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
  if (!refsRow) throw new Error("References section không tồn tại")
  if (refsRow.contentMd.includes("## Chapter 3")) throw new Error("References đã có chương 3")
  const refLines = NEW.map((s) => {
    const n = assigned.get(s.key)!
    const doiPart = s.doi ? ` DOI: ${s.doi}.` : ""
    return `[${n}] ${s.title} — ${s.venue} (${s.year}).${doiPart}`
  })
  const refsAdd = `\n\n## Chapter 3 — Fusion & Rerank — Merging Retrieval Streams\n\n${refLines.join("\n\n")}\n`
  const refsNew = refsRow.contentMd.trimEnd() + refsAdd
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: refsNew } })
  console.log("references: +", NEW.length, "mới [55]-[80] →", (refsNew.match(/\S+/g) || []).length, "từ")

  // 6) nối thêm phần Appendix chương 3
  const appxRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
  if (!appxRow) throw new Error("Appendix section không tồn tại")
  if (appxRow.contentMd.includes("## Chapter 3")) throw new Error("Appendix đã có chương 3")
  const appxNew = appxRow.contentMd.trimEnd() + "\n\n" + APPENDIX_ADD.trimEnd() + "\n"
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: appxNew } })
  console.log("appendix: +", (APPENDIX_ADD.match(/\S+/g) || []).length, "từ →", (appxNew.match(/\S+/g) || []).length, "từ")

  // 7) kiểm chứng lại từ DB
  const verify = await db.bookSection.findMany({ where: { bookId: BOOK }, select: { key: true, contentMd: true } })
  for (const v of verify) console.log("VERIFY", v.key.slice(0, 26), "→", (v.contentMd.match(/\S+/g) || []).length, "từ")
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
