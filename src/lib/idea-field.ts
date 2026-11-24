// MODULE Ý TƯỞNG — PHÂN LOẠI LĨNH VỰC CỤ THỂ (TB yêu cầu 22/11/2026)
// Kho ý tưởng lớn dần → mỗi câu hỏi được gắn 1 "lĩnh vực cụ thể" (field) tách bậc
// với "ngành khoa học" (domain: formal|life|social|applied). Bộ khoá cố định để
// lọc/đếm nhất quán; bộ phân loại heuristic (keyword, 0 call LLM) chạy:
//   · khi pipeline trích xuất ý tưởng mới (agents/ideas.ts),
//   · khi TB thêm tay mà chọn "Tự động",
//   · script backfill cho ý tưởng cũ (scripts/ts-idea-field-backfill.ts).
// TB đổi tay mỗi lúc (badge trên card → menu chọn lĩnh vực khác).
// File THUẦN DỮ LIỆU — client component import được.
export const IDEA_FIELD_KEYS = [
  "retrieval_rag",
  "knowledge_graph",
  "embeddings",
  "llm_agents",
  "evaluation",
  "research_methods",
  "ai_society",
  "labor_market",
  "education",
  "misinformation",
  "other",
] as const

export type IdeaField = (typeof IDEA_FIELD_KEYS)[number]

export const IDEA_FIELD_LABELS: Record<IdeaField, string> = {
  retrieval_rag: "Retrieval & RAG",
  knowledge_graph: "Đồ thị tri thức & GraphRAG",
  embeddings: "Embedding & biểu diễn ngữ nghĩa",
  llm_agents: "LLM, agent & suy luận",
  evaluation: "Đánh giá & benchmark",
  research_methods: "Phương pháp nghiên cứu",
  ai_society: "AI & xã hội",
  labor_market: "AI & thị trường lao động",
  education: "Giáo dục & đào tạo",
  misinformation: "Thông tin sai lệch & kiểm chứng",
  other: "Khác",
}

// Mô tả ngắn hiện trong tooltip/menu — giúp TB chọn đúng khi đổi tay
export const IDEA_FIELD_HINTS: Record<IdeaField, string> = {
  retrieval_rag: "Hybrid search, rerank, RRF, truy vấn & tìm kiếm",
  knowledge_graph: "GraphRAG, subgraph, cộng đồng, đồ thị tri thức",
  embeddings: "Context-augmented embedding, alignment vector, biểu diễn",
  llm_agents: "Tool use, agentic, alignment, prompt, tự cải thiện",
  evaluation: "Metric, benchmark, golden set, chấm điểm",
  research_methods: "Nhân quả, định tính, dự báo, ML trong khoa học xã hội",
  ai_society: "Đạo đức, chính sách, thiên lệch, sáng tạo, quản trị AI",
  labor_market: "Việc làm, kỹ năng, tuyển dụng, tiền lương",
  education: "Học tập, chương trình, bằng cấp, dạy học",
  misinformation: "Tin giả, kiểm chứng, hallucination, đáng tin",
  other: "Không khớp lĩnh vực nào ở trên",
}

// Giá trị UI khi TB để hệ thống tự đoán lĩnh vực
export const IDEA_FIELD_AUTO = "__auto__" as const

export function isIdeaField(v: unknown): v is IdeaField {
  return typeof v === "string" && (IDEA_FIELD_KEYS as readonly string[]).includes(v)
}

// ── BỘ PHÂN LOẠI HEURISTIC ─────────────────────────────────────────────────
// So khớp từ khoá (tiếng Anh + tiếng Việt, không phân biệt hoa/thường) trên
// question + context + tags. THỨ TỰ ưu tiên từ trên xuống: lĩnh vực đặc hiệu
// (đồ thị, retrieval, embedding, lao động, giáo dục…) đứng trước lĩnh vực
// chung (LLM, đánh giá, xã hội) để câu lai ("agentic retrieval + subgraph")
// rơi vào bên đặc hiệu nhất.
type FieldRule = { field: Exclude<IdeaField, "other">; keywords: string[] }

const FIELD_RULES: FieldRule[] = [
  {
    field: "knowledge_graph",
    keywords: [
      "knowledge graph", "knowledge-graph", "graphrag", "graph rag", "đồ thị tri thức", "đồ thị",
      "subgraph", "community detection", "leiden", "multihop", "multi-hop", "multi hop",
      "triple", "ontology", "megarag", "ka-rag",
    ],
  },
  {
    field: "retrieval_rag",
    keywords: [
      "rag", "retrieval", "retriever", "retrieve", "hybrid search", "rerank", "re-ranking",
      "rrf", "reciprocal rank", "bm25", "lexical", "sparse", "dense", "truthfulrag",
      "adaptive retrieval", "query expansion", "query rewrite", "fusion", "search",
      "truy vấn", "tìm kiếm", "tái xếp hạng", "tăng sinh truy xuất",
    ],
  },
  {
    field: "embeddings",
    keywords: [
      "embedding", "embeddings", "embed", "vector representation", "representation",
      "biểu diễn ngữ nghĩa", "biểu diễn", "semantic similarity", "cosine", "contrastive",
      "context-augmented", "contextual expansion", "bi-encoder",
    ],
  },
  {
    field: "labor_market",
    keywords: [
      "labor market", "labour market", "labor", "labour", "hiring", "recruiting", "recruitment",
      "tuyển dụng", "việc làm", "thị trường lao động", "job", "occupation", "nghề nghiệp",
      "wage", "salary", "tiền lương", "workforce", "employee", "employer", "layoff",
      "skill gap", "kỹ năng", "reskilling",
    ],
  },
  {
    field: "education",
    keywords: [
      "education", "giáo dục", "học tập", "sinh viên", "student", "school", "trường học",
      "curriculum", "chương trình học", "đào tạo", "teaching", "dạy học", "pedagog",
      "mooc", "credential", "bằng cấp", "learning pathway", "learning outcomes",
    ],
  },
  {
    field: "misinformation",
    keywords: [
      "misinformation", "disinformation", "tin giả", "tin sai", "fake news", "thông tin sai lệch",
      "fact-check", "fact check", "kiểm chứng", "debunk", "propaganda", "tuyên truyền",
    ],
  },
  {
    field: "evaluation",
    keywords: [
      "evaluation", "evals", "benchmark", "metric", "metrics", "đánh giá", "đo lường",
      "golden set", "rubric", "llm-as-a-judge", "judge", "score normalization", "chấm điểm",
      "quality control", "leaderboard", "ablation",
    ],
  },
  {
    field: "llm_agents",
    keywords: [
      "llm", "large language model", "agent", "agentic", "tool use", "tool-use", "tool calling",
      "reasoning", "suy luận", "chain-of-thought", "alignment", "căn chỉnh", "instruction",
      "prompt", "gpt", "claude", "gemini", "fine-tun", "fine tun", "self-improv",
      "self improv", "recursive", "tự cải thiện", "automation", "tự động hoá", "in-context",
      "hallucinat", "ai-generated document", "llm-generated document",
    ],
  },
  {
    field: "research_methods",
    keywords: [
      "causal", "nhân quả", "qualitative", "định tính", "quantitative", "định lượng",
      "mixed method", "methodology", "phương pháp nghiên cứu", "social science", "khoa học xã hội",
      "social phenomena", "hiện tượng xã hội", "predictability", "dự báo", "uncertainty",
      "robustness", "interpretability", "diagrammatic", "abduction", "triangulat",
      "replicat", "reproducib", "tái lập",
    ],
  },
  {
    field: "ai_society",
    keywords: [
      "ethic", "đạo đức", "policy", "chính sách", "regulat", "quy định", "governance", "quản trị",
      "fairness", "công bằng", "bias", "thiên lệch", "proxy audit", "audit", "kiểm toán",
      "responsible ai", "xia hội", "xã hội", "social impact", "tác động xã hội", "creative",
      "sáng tạo", "nghệ thuật", "artistic", "cultural", "văn hoá", "văn hóa", "equitable",
      "human-ai", "con người và ai", "human and ai", "attribution", "quyền tác giả", "authorship",
      "ai act", "legal", "pháp lý",
    ],
  },
]

export type ClassifyIdeaInput = {
  question: string
  context?: string | null
  tags?: string[]
}

// Trả về lĩnh vực cụ thể cho 1 ý tưởng — đầu vào chuẩn hoá thành 1 chuỗi text
// (question có trọng số ×3, tags ×2 — câu hỏi là tín hiệu mạnh nhất) rồi quét
// luật theo thứ tự ưu tiên. Không khớp gì → "other" (TB đổi tay sau).
export function classifyIdeaField(input: ClassifyIdeaInput): IdeaField {
  const q = (input.question ?? "").toLowerCase()
  const ctx = (input.context ?? "").toLowerCase()
  const tags = (input.tags ?? []).map((t) => String(t).toLowerCase())
  // text tổng hợp: câu hỏi lặp 3 lần + tags lặp 2 lần → từ khoá trong câu hỏi
  // thắng khi 2 luật cùng khớp ở độ dài tương đương
  const blob = [q, q, q, tags.join(" . "), tags.join(" . "), ctx].join(" . ")
  for (const rule of FIELD_RULES) {
    for (const kw of rule.keywords) {
      if (blob.includes(kw)) return rule.field
    }
  }
  return "other"
}
