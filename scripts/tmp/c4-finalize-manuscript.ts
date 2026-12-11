// HOÀN TẤT BIÊN TẬP ĐỢT 2 CHƯƠNG 4 "Retrieval Units & Contextual Embeddings" (TB chỉ thị 11/12):
// 1) Đọc bản thảo hợp nhất đợt 1 (scripts/tmp/ch4-merged-draft.md) — trích dẫn dạng {{key}}
// 2) Gộp trích dẫn liền kề "{{a}} {{b}}" → "{{a, b}}" theo quy ước sách ([n, n])
// 3) Nguồn ĐÃ CÓ từ chương 1/2/3 giữ số cũ (đối chiếu tiêu đề trước khi ghi); nguồn MỚI
//    đánh số tiếp theo toàn sách từ [81] theo thứ tự xuất hiện → thay {{key}} → [n]
// 4) Lưu BookSection body:<ch4Id> = nội dung chương hoàn chỉnh
// 5) NỐI thêm vào References Kết sách: "## Chapter 4 …" + 15 nguồn mới [81]-[95]
// 6) NỐI thêm vào Appendix Kết sách: khối chương 4 (scripts/tmp/c4-appendix-block.md)
import { PrismaClient } from "@prisma/client"
import { readFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH4 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555" // Retrieval Units & Contextual Embeddings

// ── 27 nguồn tái dùng từ chương 1/2/3 (giữ số mục References toàn sách) ──────
const REUSED: Record<string, number> = {
  "kg-survey": 1,
  "simple-effective": 3,
  communitykg: 5,
  "star-rag": 6,
  "tog-2": 12,
  "mkg-rag": 15,
  incentivizing: 20,
  "sparse-read": 21,
  cobbleai: 22,
  "agentic-reasoning-survey": 24,
  pilotrl: 25,
  "beyond-leaderboard": 29,
  "customer-service-qa": 32,
  "llm-agents-qa-survey": 36,
  frag: 37,
  icecet: 38,
  recap: 39,
  hybridrag: 43,
  "iot-compliance": 44,
  talk2doc: 61,
  trirag: 63,
  skinmind: 65,
  "doc-graphrag": 74,
  "tor-rag": 75,
  "hive-mem": 76,
  memfolder: 77,
  "schema-matching": 79,
}

// ── 15 nguồn MỚI của chương 4 (theo thứ tự xuất hiện → [81]…[95]) ─────────────
type Src = { key: string; title: string; venue: string; year: string; doi?: string }
const NEW: Src[] = [
  { key: "topology-hub", title: "Topology Hub Optimal Transport: Eliminating Long Context Dilution at Flash Speed", venue: "arXiv", year: "2026" },
  { key: "megarag", title: "MegaRAG: Multimodal Knowledge Graph-Based Retrieval Augmented Generation", venue: "Annual Meeting of the Association for Computational Linguistics", year: "2026", doi: "10.18653/v1/2026.acl-long.2218" },
  { key: "tcm-qa", title: "Improving TCM question answering through tree-organized self-reflective retrieval with LLMs", venue: "Frontiers in Medicine", year: "2026", doi: "10.3389/fmed.2026.1752778" },
  { key: "decision-columns", title: "Decision Columns as an Index: Interpretable Embeddings for Explainable Entity Matching and Search", venue: "arXiv", year: "2026" },
  { key: "from-rag-to-memory", title: "From RAG to Memory: Non-Parametric Continual Learning for Large Language Models", venue: "arXiv", year: "2025" },
  { key: "raptor", title: "RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", venue: "arXiv", year: "2024" },
  { key: "gov-scheme", title: "Hybrid Retrieval for Government Scheme Search in English and Marathi", venue: "arXiv", year: "2026" },
  { key: "medrag", title: "MedRAG: Enhancing Retrieval-augmented Generation with Knowledge Graph-Elicited Reasoning for Healthcare Copilot", venue: "International World Wide Web Conference (WWW)", year: "2025", doi: "10.1145/3696410.3714782" },
  { key: "kg-guided", title: "Knowledge Graph-Guided Retrieval Augmented Generation", venue: "Conference of the North American Chapter of the Association for Computational Linguistics (NAACL)", year: "2025", doi: "10.18653/v1/2025.naacl-long.449" },
  { key: "sumedang", title: "A Hybrid Semantic Question Answering System for the History of Sumedang Larang: Integrating Retrieval-Augmented Generation, Knowledge Graph, and Ontology", venue: "International Conference on Software Engineering and Information Technology (ICoSEIT)", year: "2025", doi: "10.1109/icoseit67010.2025.11290830" },
  { key: "decision-support", title: "Construction of intelligent decision support systems through integration of retrieval-augmented generation and knowledge graphs", venue: "Scientific Reports", year: "2025", doi: "10.1038/s41598-025-19257-3" },
  { key: "long-context-scaling", title: "Effective Long-Context Scaling of Foundation Models", venue: "Conference of the North American Chapter of the Association for Computational Linguistics (NAACL)", year: "2024", doi: "10.18653/v1/2024.naacl-long.260" },
  { key: "mirix2", title: "MIRIX-2.0: Multi-Agent Memory System", venue: "Hugging Face Papers", year: "2026" },
  { key: "embodied-harness", title: "Embodied-Harness: Towards Recursive Self-Improvement for Robotic Manipulation", venue: "arXiv", year: "2026" },
  { key: "dycraft", title: "DyCraft: An Agentic System for Long-Horizon 4D Scene Generation", venue: "Hugging Face Papers", year: "2026" },
]

const APPENDIX_ADD = readFileSync("scripts/tmp/c4-appendix-block.md", "utf-8")

// đối chiếu dấu hiệu tiêu đề nguồn tái dùng với dòng [n] thật trong References
const REUSED_PAT: Record<string, RegExp> = {
  "kg-survey": /Survey of Knowledge Graph Enhanced/i,
  "simple-effective": /Simple [Ii]s Effective/i,
  communitykg: /CommunityKG/i,
  "star-rag": /STAR-RAG/i,
  "tog-2": /Think-on-Graph 2/i,
  "mkg-rag": /mKG-RAG/i,
  incentivizing: /Incentivizing Self-Learning/i,
  "sparse-read": /Read Less, Solve More/i,
  cobbleai: /CobbleAI/i,
  "agentic-reasoning-survey": /Survey of Agentic Reasoning/i,
  pilotrl: /PilotRL/i,
  "beyond-leaderboard": /Beyond the Leaderboard/i,
  "customer-service-qa": /Customer Service Question Answering/i,
  "llm-agents-qa-survey": /Survey of Large Language Model Agents for Question Answering/i,
  frag: /FRAG: A Flexible Modular/i,
  icecet: /Electrical, Computer, and Energy Technologies|ICECET/i,
  recap: /ReCAP/i,
  hybridrag: /HybridRAG/i,
  "iot-compliance": /IoT Device Security/i,
  talk2doc: /Talk2Doc/i,
  trirag: /Extending TriRAG/i,
  skinmind: /SkinMind/i,
  "doc-graphrag": /Document GraphRAG/i,
  "tor-rag": /ToR-RAG/i,
  "hive-mem": /HiVe-Mem/i,
  memfolder: /MemFolder/i,
  "schema-matching": /Schema Matching/i,
}

async function main() {
  // 0) đối chiếu số tái dùng với References hiện có (trước khi ghi bất cứ thứ gì)
  const refsPre = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
  if (!refsPre) throw new Error("References section không tồn tại")
  if (refsPre.contentMd.includes("## Chapter 4")) throw new Error("References ĐÃ có chương 4 — không chạy lại")
  const entryLines = refsPre.contentMd.split("\n").filter((l) => /^\[\d+\]/.test(l.trim()))
  for (const [k, n] of Object.entries(REUSED)) {
    const line = entryLines.find((e) => e.trim().startsWith(`[${n}]`))
    const pat = REUSED_PAT[k]
    if (!line || !pat || !pat.test(line)) {
      throw new Error(`Đối chiếu tái dùng sai: [${n}] ${k} → ${line ? line.slice(0, 70) : "(không có)"}`)
    }
  }
  console.log("✓ đối chiếu", Object.keys(REUSED).length, "số tái dùng với References hiện có")

  let draft = readFileSync("scripts/tmp/ch4-merged-draft.md", "utf-8")

  // 1) gộp trích dẫn liền kề "{{a}} {{b}}" → "{{a, b}}" (quy ước [n, n])
  let merged = 0
  for (;;) {
    const next = draft.replace(/\{\{([^}]+)\}\}\s*\{\{([^}]+)\}\}/g, (_m, a: string, b: string) => `{{${a}, ${b}}}`)
    if (next === draft) break
    merged += 1
    draft = next
  }
  console.log("gộp trích dẫn liền kề: hệt", merged, "vòng")

  // 2) gán số: nguồn mới theo thứ tự xuất hiện từ [81]; nguồn cũ giữ số
  const assigned = new Map<string, number>()
  let next = 81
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

  // 3) kiểm tra tính liên tục của khối số mới [81]-[95] và đủ 15 nguồn được trích
  const newNums = [...assigned.values()].sort((a, b) => a - b)
  const expect = Array.from({ length: 15 }, (_, i) => 81 + i)
  if (JSON.stringify(newNums) !== JSON.stringify(expect)) {
    throw new Error(`Số nguồn mới sai liên tục: ${newNums.join(",")}`)
  }
  for (const s of NEW) {
    if (!assigned.has(s.key)) throw new Error(`Nguồn mới "${s.key}" không được trích trong bản thảo`)
  }
  const bodyWords = (draft.trim().match(/\S+/g) || []).length
  const commaGroups = (draft.match(/\[\d+(?:, \d+)+\]/g) || []).length
  console.log(`body hoàn chỉnh: ${bodyWords} từ | nhóm [n, n]: ${commaGroups} | nguồn mới: ${assigned.size}`)

  // 4) lưu body chương 4
  const bodyRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH4}` } } })
  if (bodyRow && (bodyRow.contentMd || "").trim()) console.log("LƯU Ý: body:ch4 đã có nội dung — ghi đè bằng bản mới")
  await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK, key: `body:${CH4}` } },
    create: { bookId: BOOK, key: `body:${CH4}`, contentMd: draft },
    update: { contentMd: draft },
    select: { updatedAt: true },
  })
  console.log("body:ch4 saved")

  // 5) nối thêm phần References chương 4 (15 nguồn mới; nguồn tái dùng đã có mục riêng)
  const refLines = NEW.map((s) => {
    const n = assigned.get(s.key)!
    const doiPart = s.doi ? ` DOI: ${s.doi}.` : ""
    return `[${n}] ${s.title} — ${s.venue} (${s.year}).${doiPart}`
  })
  const refsAdd = `\n\n## Chapter 4 — Retrieval Units & Contextual Embeddings\n\n${refLines.join("\n\n")}\n`
  const refsNew = refsPre.contentMd.trimEnd() + refsAdd
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: refsNew } })
  console.log("references: +", NEW.length, "mới [81]-[95] →", (refsNew.match(/\S+/g) || []).length, "từ")

  // 6) nối thêm phần Appendix chương 4
  const appxRow = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
  if (!appxRow) throw new Error("Appendix section không tồn tại")
  if (appxRow.contentMd.includes("## Chapter 4")) throw new Error("Appendix đã có chương 4")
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
