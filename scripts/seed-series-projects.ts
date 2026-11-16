// SEED 13 ĐỀ TÀI SERIES "BẢN ĐỒ CÁC HỆ THỐNG RAG HIỆN ĐẠI" vào Cổng 1
// (TB yêu cầu 16/11/2026 — kế hoạch chi tiết: docs/SERIES-RAG-SYSTEMS.md).
// Mỗi bài = 1 charter RAGS-00…12, productType "series", domain "formal",
// status pending_gate1 + GateDecision(1, pending) — TB duyệt từng bài tại Cổng 1.
// Idempotent theo code (insertCharters bỏ qua code đã có).
// Chạy: bun run --env-file=.env scripts/seed-series-projects.ts
import { insertCharters, type CharterProposal } from "../src/lib/agents/scout"
import { logAgentRun } from "../src/lib/agents/llm"
import { db } from "../src/lib/db"

const SERIES = "Series 13 bài 'Bản đồ các hệ thống RAG hiện đại' (ngoài RAG/GraphRAG/LightRAG/LazyGraphRAG) — mỗi bài 1 hệ chính + hệ vệ tinh, khuôn: nguyên lý → hiện thực trong THE SOURCE → khi nào chọn. Góc khác biệt: mọi bài đối chiếu hệ thống production thật (~1.300 nguồn, Hybrid GraphRAG + Agentic Verifier), không review paper suông."

function charter(p: Omit<CharterProposal, "productType" | "domain">): CharterProposal {
  return { ...p, productType: "series", domain: "formal" }
}

const proposals: CharterProposal[] = [
  charter({
    code: "RAGS-00",
    title: "Bản đồ tiến hoá RAG 2020–2026: từ Naive đến Modular",
    charterNote: `Bài mở màn series (0/13). ${SERIES} Bài này dựng trục xương sống: naive RAG → advanced (pre/post-retrieval) → modular → agentic, mỗi thế hệ giải được điểm nghẽn nào của thế hệ trước.`,
    researchQuestions: [
      { q: "Pipeline RAG tiến hoá qua các thế hệ nào và mỗi thế hệ giải quyết được điểm nghẽn cụ thể nào của thế hệ trước?", type: "mô tả" },
    ],
    scopeIn: "Taxonomy naive/advanced/modular/agentic RAG theo survey chuẩn 2023–2026; bản đồ 4 tầng pipeline của The Source làm ví dụ xuyên suốt.",
    scopeOut: "Đi sâu từng hệ riêng (các bài 1–12 của series đảm nhiệm); multilingual RAG; multimodal.",
    keywords: ["RAG", "retrieval augmented generation", "modular RAG", "agentic RAG", "taxonomy", "pipeline"],
    seedSources: [
      { title: "Retrieval-Augmented Generation for Large Language Models: A Survey", doi: "10.48550/arXiv.2312.10997", why: "Survey gốc dựng taxonomy naive → advanced → modular — khung xương của bài." },
      { title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (RAG gốc, Lewis et al.)", doi: "10.48550/arXiv.2005.11401", why: "Bài báo khai sinh khái niệm RAG (2020) — mốc xuất phát trục thời gian." },
    ],
    milestones: [
      { name: "Dựng trục tiến hoá + sơ đồ 4 tầng The Source", target: "T+1 tuần", done: false },
      { name: "Viết bài + đối chiếu Golden set", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-01",
    title: "Sửa ở đầu vào: HyDE, Query2doc và nghệ thuật biến câu hỏi thành tài liệu",
    charterNote: `Bài 1/13 — họ A (tiến hoá pipeline). ${SERIES} Nhân vật chính HyDE: sinh 'tài liệu giả định' rồi embed tài liệu đó; vệ tinh Query2doc, Step-back prompting.`,
    researchQuestions: [
      { q: "Vì sao embedding một tài liệu giả định do LLM sinh ra lại gần vùng ngữ nghĩa của tài liệu thật hơn là embedding câu hỏi trực tiếp, và cơ chế này gãy ở loại câu hỏi nào?", type: "nhân quả" },
    ],
    scopeIn: "Query transformation: HyDE, Query2doc, Step-back; chi phí LLM call thêm ở tầng query; so với query rewrite của CRAG-lite trong The Source.",
    scopeOut: "Rank fusion đa truy vấn (bài 2); thay đổi phía passage (bài 3).",
    keywords: ["HyDE", "hypothetical document", "query expansion", "Query2doc", "step-back prompting", "embedding"],
    seedSources: [
      { title: "Precise Zero-Shot Dense Retrieval without Relevance Labels (HyDE)", doi: "10.48550/arXiv.2212.10496", why: "Bài báo gốc HyDE — cơ chế giả định tài liệu, kết quả zero-shot." },
      { title: "Query2doc: Query Expansion with Large Language Models", doi: "10.48550/arXiv.2303.17512", why: "Mở rộng query bằng prompt few-shot — vệ tinh so sánh trực tiếp." },
      { title: "Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models", doi: "10.48550/arXiv.2310.06117", why: "Step-back prompting — biến câu hỏi cụ thể thành câu hỏi khái niệm trước khi tra." },
    ],
    milestones: [
      { name: "Phân tích cơ chế vùng ngữ nghĩa của HyDE", target: "T+1 tuần", done: false },
      { name: "Đối chiếu chi phí query-side vs passage-side", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-02",
    title: "RAG-Fusion và RRF: gộp nhiều luồng truy vấn bằng một công thức 60 năm tuổi",
    charterNote: `Bài 2/13 — case study production thật: The Source chạy RRF k=60 fuse dense + lexical ở mức nguồn. ${SERIES}`,
    researchQuestions: [
      { q: "Reciprocal Rank Fusion gộp nhiều bảng xếp hạng ổn hơn từng bảng riêng ở cơ chế nào, và vì sao nó khoan dung với thang điểm lệch nhau giữa dense và lexical?", type: "nhân quả" },
    ],
    scopeIn: "RAG-Fusion (multi-query + RRF); RRF gốc Cormack 2009; kinh nghiệm RRF source-level k=60 trong The Source; so sánh với weighted score fusion.",
    scopeOut: "Rerank bằng LLM (bài sau); query rewrite (bài 1).",
    keywords: ["RAG-Fusion", "reciprocal rank fusion", "RRF", "hybrid search", "multi-query", "rank fusion"],
    seedSources: [
      { title: "Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods (Cormack et al., SIGIR 2009)", doi: "10.1145/1571941.1572114", why: "Bài báo gốc của công thức RRF — nền của toàn bài." },
      { title: "RAG-Fusion — Introducing Multi-Query & Reciprocal Rank Fusion (Raudaschl)", doi: null, why: "Tác giả khái niệm RAG-Fusion (2023) — kết hợp LLM multi-query với RRF." },
    ],
    milestones: [
      { name: "Giải phẫu công thức RRF + thí dụ số", target: "T+1 tuần", done: false },
      { name: "Số liệu production The Source: dense/lexical/fused", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-03",
    title: "Contextual Retrieval: nhúng ngữ cảnh vào embedding và bài toán re-embed toàn kho",
    charterNote: `Bài 3/13 — case study production thật: The Source vừa re-embed toàn kho (~10M token) với prefix [domain · venue · năm] theo đúng tinh thần Anthropic Contextual Retrieval. ${SERIES}`,
    researchQuestions: [
      { q: "Thêm ngữ cảnh nguồn (domain · venue · năm) vào đầu chuỗi embedding cải thiện truy vấn ở nhóm câu hỏi nào nhiều nhất, và chi phí re-embed toàn kho được mở lại thế nào?", type: "dự báo" },
    ],
    scopeIn: "Anthropic Contextual Retrieval/Contextual BM25 (09/2024); prefix chuẩn hoá của The Source; quy trình re-embed toàn kho + đồng bộ pgvector; late chunking (Jina) như phương án họ hàng.",
    scopeOut: "Late interaction ColBERT (khác cơ chế); multimodal.",
    keywords: ["contextual retrieval", "contextual embeddings", "re-embed", "pgvector", "BM25", "chunking"],
    seedSources: [
      { title: "Introducing Contextual Retrieval (Anthropic, 09/2024)", doi: null, why: "Bài gốc khái niệm — prefix ngữ cảnh trước khi embed, giảm 49% lỗi truy vấn." },
      { title: "The Probabilistic Relevance Framework: BM25 and Beyond (Robertson & Zaragoza)", doi: "10.1561/1500000019", why: "Nền tảng BM25 để nói cặp contextual embeddings + contextual BM25." },
      { title: "Late Chunking: Contextual Chunk Embeddings for Long Documents (Jina AI)", doi: "10.48550/arXiv.2409.04701", why: "Hướng thay thế: embed tài liệu dài trước, cắt chunk sau." },
    ],
    milestones: [
      { name: "Kể chuyện re-embed 10M token thật", target: "T+1 tuần", done: false },
      { name: "Phân tích khi nào contextual prefix đáng giá", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-04",
    title: "RAPTOR: cây tóm tắt phân cấp và bài học cắt tầng cho kho nhỏ",
    charterNote: `Bài 4/13 — case study production thật: The Source chạy mini-RAPTOR 2 tầng (digest domain) đúng vì kho nhỏ không cần cây sâu. ${SERIES}`,
    researchQuestions: [
      { q: "Tra ở tầng tóm tắt thắng tra từng đoạn gốc ở loại câu hỏi nào, và với kho ~1.300 nguồn thì cây mấy tầng là điểm lợi nhuận biên giảm về 0?", type: "dự báo" },
    ],
    scopeIn: "RAPTOR (cụm → tóm tắt đệ quy → tra mọi tầng); mini-RAPTOR 2 tầng của The Source; SiReRAG multi-granularity; chi phí LLM mỗi tầng.",
    scopeOut: "Đồ thị tri thức trích xuất (bài 5 HippoRAG); community detection Leiden.",
    keywords: ["RAPTOR", "hierarchical summarization", "retrieval tree", "multi-granularity", "SiReRAG", "digest"],
    seedSources: [
      { title: "RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", doi: "10.48550/arXiv.2401.18059", why: "Bài báo gốc — cây tóm tắt đệ quy, cải thiện rõ trên NarrativeQA/QASPER." },
      { title: "SiReRAG: Multi-granularity Semantic Representation for Retrieval", doi: "10.48550/arXiv.2412.13144", why: "Mở rộng multi-granularity không cần cây — vệ tinh so sánh." },
    ],
    milestones: [
      { name: "Giải phẫu thuật toán cụm + cây RAPTOR", target: "T+1 tuần", done: false },
      { name: "Đối chiếu mini-RAPTOR 2 tầng đang chạy", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-05",
    title: "HippoRAG: học Não người sắp xếp bộ nhớ và Personalized PageRank",
    charterNote: `Bài 5/13 — hệ thống đẹp nhất về mặt khoa học thần kinh: mô phỏng hippocampus (KG + PPR làm memory index). ${SERIES} Đối chiếu trực tiếp với KG path mode 2-hop của The Source.`,
    researchQuestions: [
      { q: "Cơ chế memory index kiểu hippocampus (đồ thị ba thành + Personalized PageRank) giúp truy vấn đa bước tốt hơn vector search thuần nhờ đâu, và tốn thêm bao nhiêu ở tầng xây dựng?", type: "nhân quả" },
    ],
    scopeIn: "HippoRAG (NeurIPS 2024) + HippoRAG 2 (2025); lý thuyết hippocampal memory indexing theory; so sánh với KG path 2-hop của The Source (cùng mục đích, không LLM).",
    scopeOut: "Bộ nhớ dài hạn dạng hội thoại (MemGPT/Mem0 — ngoài phạm vi series); bài viết không đi sâu trích xuất đồ thị bằng LLM nặng.",
    keywords: ["HippoRAG", "hippocampus", "personalized PageRank", "knowledge graph", "memory index", "multi-hop"],
    seedSources: [
      { title: "HippoRAG: Neurobiologically Inspired Long-Term Memory for Large Language Models", doi: "10.48550/arXiv.2405.14831", why: "Bài báo gốc — mô hình não bộ + PPR, tăng mạnh multi-hop QA." },
      { title: "From RAG to Memory: Non-Parametric Continual Learning for LLMs (HippoRAG 2)", doi: "10.48550/arXiv.2502.14802", why: "Bản 2 — mở rộng từ single-hop sang agentic multi-hop." },
    ],
    milestones: [
      { name: "Mô tả tương não bộ: neocortex ↔ hippocampus ↔ parahippocampus", target: "T+1 tuần", done: false },
      { name: "So sánh PPR vs KG path 2-hop", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-06",
    title: "Self-RAG: dạy mô hình tự phê bình bằng reflection token",
    charterNote: `Bài 6/13 — hướng 'đào tạo' thay vì 'ghép hệ': mô hình tự phát token phê bình quyết định retrieve lúc nào, tin nguồn nào. ${SERIES} Đối chiếu: verifier của The Source đóng vai reflection nhưng không cần train.`,
    researchQuestions: [
      { q: "Reflection token (tự phê bình khi sinh) thay được hệ thống kiểm chứng bên ngoài đến đâu, và đánh đổi lớn nhất nằm ở đâu — chi phí huấn luyện hay khả năng kiểm toán?", type: "mô tả" },
    ],
    scopeIn: "Self-RAG (reflection tokens, train theo framework DPO); Speculative RAG (model nhỏ draft, model lớn verify); vai verifier trong The Source.",
    scopeOut: "Sửa sai retrieval ở tầng hệ thống (bài 7 CRAG); agent đa vai (bài 10).",
    keywords: ["Self-RAG", "reflection token", "self-critique", "speculative RAG", "verifier", "training"],
    seedSources: [
      { title: "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection", doi: "10.48550/arXiv.2310.11511", why: "Bài báo gốc — 4 loại reflection token, framework train theo chiều thị giác." },
      { title: "Speculative RAG: Enhancing Retrieval Augmented Generation through Drafting", doi: "10.48550/arXiv.2407.08223", why: "Phân tách nhỏ-lớn: model nhỏ đề xuất, model lớn kiểm — vệ tinh cùng tinh thần tự phê bình." },
    ],
    milestones: [
      { name: "Giải mã 4 reflection token", target: "T+1 tuần", done: false },
      { name: "Đối chiếu verifier tách rời vs tự phê bình", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-07",
    title: "CRAG: khi retrieval sai, sửa ở đâu trước?",
    charterNote: `Bài 7/13 — case study production thật: The Source chạy CRAG-lite (gộp grader + query rewrite 1 call, tối đa 2 vòng). ${SERIES}`,
    researchQuestions: [
      { q: "Trong ba phương án chữa retrieval sai — grader chặn trước, rewrite truy vấn, fallback web search — thứ tự áp dụng nào hoá giải rẻ nhất từng loại lỗi (thiếu nguồn, lệch truy vấn, kho không có dữ liệu)?", type: "nhân quả" },
    ],
    scopeIn: "CRAG gốc (grader nhẹ + Knowledge refinement + web search); CRAG-lite của The Source (grader + rewrite gộp 1 call, cap 2 vòng); chi phí từng vòng.",
    scopeOut: "Phê bình của chính mô hình sinh (bài 6 Self-RAG); router (bài 8).",
    keywords: ["corrective RAG", "CRAG", "grader", "query rewrite", "web search fallback", "self-correction"],
    seedSources: [
      { title: "Corrective Retrieval Augmented Generation (CRAG)", doi: "10.48550/arXiv.2401.15884", why: "Bài báo gốc — evaluator retrieval nhẹ + mạng lưới tìm kiếm ngoài làm lưới an toàn." },
      { title: "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection", doi: "10.48550/arXiv.2310.11511", why: "Đối chiếu bắt buộc: phê bình huấn luyện vs phê bình hệ thống." },
    ],
    milestones: [
      { name: "Phân loại lỗi retrieval + phương án chữa", target: "T+1 tuần", done: false },
      { name: "Số liệu CRAG-lite thật trong pipeline", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-08",
    title: "Adaptive-RAG: router câu hỏi và bài học route bằng domain thay vì classifier",
    charterNote: `Bài 8/13 — case study production thật: The Source dùng Tier 0 soft-router theo type câu hỏi (mô tả/nhân quả/dự báo) — route rẻ, không tốn LLM. ${SERIES}`,
    researchQuestions: [
      { q: "Router theo độ phức tạp câu hỏi (no-retrieval / single-hop / multi-hop) tiết kiệm bao nhiêu so với full pipeline, và chi phí route sai tăng theo kiểu câu hỏi thế nào?", type: "nhân quả" },
    ],
    scopeIn: "Adaptive-RAG (phân loại độ phức tạp → nhánh xử lý); StructRAG (chọn cấu trúc hoá theo loại câu hỏi); Tier 0 soft-router của The Source; dự báo nhóm câu hỏi thiếu tín hiệu route.",
    scopeOut: "Retrieve chủ động từng bước khi đang sinh (bài 9 FLARE); sửa sai sau khi retrieval (bài 7).",
    keywords: ["Adaptive-RAG", "query routing", "complexity classifier", "StructRAG", "soft router", "tiered retrieval"],
    seedSources: [
      { title: "Adaptive-RAG: Learning to Adapt Retrieval-Augmented LLMs through Question Complexity", doi: "10.48550/arXiv.2403.14403", why: "Bài báo gốc — classifier độ phức tạp điều phối 3 nhánh pipeline." },
      { title: "StructRAG: Boosting Knowledge Intensive Reasoning of LLMs via Inference-time Hybrid Data Structurization", doi: "10.48550/arXiv.2410.08815", why: "Router chọn cấu trúc (bảng/đồ thị/catalog) theo loại câu — cùng họ routing." },
    ],
    milestones: [
      { name: "Bộ khung routing 3 nhánh + chi phí từng nhánh", target: "T+1 tuần", done: false },
      { name: "Kinh nghiệm route theo type câu hỏi", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-09",
    title: "FLARE và IRCoT: retrieve chủ động — đo độ tự tin ngay khi đang viết",
    charterNote: `Bài 9/13 — chủ đề đẹp: dừng đúng lúc mô hình sắp bịa. ${SERIES} Đối chiếu: The Source chọn budget cap (researcher 8 call) thay vì active loop vô hạn — bài phân tích đánh đổi.`,
    researchQuestions: [
      { q: "Vì sao 'đo độ tự tin khi đang sinh rồi retrieve đúng lúc' (FLARE) rẻ hơn 'retrieve ở mọi bước suy luận' (IRCoT) mà vẫn giữ chất lượng đa bước, và active loop kiểu này khống chế ngân sách thế nào?", type: "nhân quả" },
    ],
    scopeIn: "FLARE (active retrieval theo xác xuất token); IRCoT (interleaved retrieval + chain-of-thought); Self-Ask; bài học budget cap của The Source.",
    scopeOut: "Router đầu vào (bài 8); deep research toàn trình (bài 10).",
    keywords: ["FLARE", "active retrieval", "IRCoT", "chain of thought", "multi-hop", "confidence"],
    seedSources: [
      { title: "Active Retrieval Augmented Generation (FLARE)", doi: "10.48550/arXiv.2305.06983", why: "Bài báo gốc — sinh câu chờ, đo confidence, retrieve khi sắp bịa." },
      { title: "Interleaving Retrieval with Chain-of-Thought Reasoning (IRCoT)", doi: "10.48550/arXiv.2212.10509", why: "Retrieve từng bước CoT — đối trọng để so chi phí." },
      { title: "Measuring and Narrowing the Compositionality Gap in Language Models (Self-Ask)", doi: "10.48550/arXiv.2210.03350", why: "Tách câu hỏi thành câu con trước khi tra — vệ tinh cùng họ." },
    ],
    milestones: [
      { name: "Cơ chế FLARE: forward-looking + confidence", target: "T+1 tuần", done: false },
      { name: "Đối chiếu active loop vs budget cap", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-10",
    title: "Deep Research: agent tìm kiếm 30 phút và bài toán ngân sách của viện một người",
    charterNote: `Bài 10/13 — xu hướng lớn nhất 2025. ${SERIES} Đối chiếu trực tiếp: pipeline 5 vai của The Source (scout → researcher → writer → reviewers → factcheck) chính là 'Deep Research có ngân sách'.`,
    researchQuestions: [
      { q: "Deep Research thu lợi từ duyệt web chục phút ở cụ thể bước nào của chu trình tìm–đọc–tổng hợp, và phiên bản có ngân sách chặt của một hệ một người đạt tới đâu trên chính thang đo đó?", type: "mô tả" },
    ],
    scopeIn: "OpenAI Deep Research (02/2025), Gemini Deep Research (12/2024); Search-o1 (pause-reason-search-resume); ITER-RETGEN; pipeline 5 vai của The Source như DR có ngân sách.",
    scopeOut: "Đào tạo mô hình reasoning (ngoài phạm vi); benchmark agentic full web.",
    keywords: ["deep research", "agentic search", "Search-o1", "research agent", "budget", "multi-agent"],
    seedSources: [
      { title: "Search-o1: Agentic Retrieval-Augmented Reasoning (pause-reason-search-resume)", doi: "10.48550/arXiv.2501.05366", why: "Thiết kế cơ chế tạm dừng suy luận để tra — dạng thu gọn của DR." },
      { title: "Enhancing Retrieval-Augmented LLMs with Iterative Retrieval-Generation Synergy (ITER-RETGEN)", doi: "10.48550/arXiv.2305.15294", why: "Vòng lặp retrieve–generate–re-retrieve — nền của các agent duyệt web." },
    ],
    milestones: [
      { name: "Bóc tách chu trình DR thành từng bước", target: "T+1 tuần", done: false },
      { name: "So DR vs pipeline 5 vai có ngân sách", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-11",
    title: "LongRAG và những đơn vị retrieval phi truyền thống",
    charterNote: `Bài 11/13 — câu hỏi ngược thị trường: cả ngành đang cố chunk khéo, LongRAG hỏi 'vì sao phải cắt nhỏ?'. ${SERIES} The Source chọn đơn vị riêng: source + digest.`,
    researchQuestions: [
      { q: "Tra theo đơn vị dài (cả chương ~30k token) thay đổi chất lượng ở nhóm câu hỏi nào so với tra theo nguồn + digest, và đơn vị nào rẻ hơn về chi phí ngôn ngữ đưa vào LLM?", type: "nhân quả" },
    ],
    scopeIn: "LongRAG (đơn vị dài, lazy aggregation); TableRAG (schema trước dữ liệu sau); lựa chọn source + digest của The Source; tính bài unit-vs-cost.",
    scopeOut: "Cấu trúc hoá theo loại câu hỏi (bài 8); multimodal retrieval.",
    keywords: ["LongRAG", "retrieval unit", "long context", "TableRAG", "chunking", "digest"],
    seedSources: [
      { title: "LongRAG: Enhancing Retrieval-Augmented Generation with Long-context LLMs", doi: "10.48550/arXiv.2406.18519", why: "Bài báo gốc — đơn vị tra dài, tận dụng long-context LLM." },
      { title: "TableRAG: Million-Token Table Understanding with Retrieval-Augmented Generation", doi: "10.48550/arXiv.2410.16087", why: "Đơn vị đặc thù bảng: tra schema trước, ô dữ liệu sau." },
    ],
    milestones: [
      { name: "Phân tích tradeoff đơn vị dài vs ngắn", target: "T+1 tuần", done: false },
      { name: "Bài học chọn nguồn + digest làm đơn vị", target: "T+2 tuần", done: false },
    ],
  }),
  charter({
    code: "RAGS-12",
    title: "Đo lường RAG: RAGAS, ARES và bài học tự xây golden set",
    charterNote: `Bài 12/13 (đóng series) — đo được mới tối ưu được. ${SERIES} Case study thật: The Source tự xây golden set 80 câu + qrels + LLM-as-judge, chỉ số chính relevance@6, shadow mode cho retrieval v2.`,
    researchQuestions: [
      { q: "Đánh giá tự động (LLM-as-judge trên golden set có qrels) phản ánh đúng chất lượng mà người đọc cảm nhận đến đâu, và sai lệch có hệ thống của nó nằm ở nhóm câu hỏi nào?", type: "mô tả" },
    ],
    scopeIn: "RAGAS (faithfulness, answer relevancy, context precision); ARES (đánh giá tự động có học); TruLens; golden set 80 câu + qrels + relevance@6 + shadow mode của The Source; DSPy như hướng tối ưu theo metric.",
    scopeOut: "Đào tạo lại retriever; benchmark ngoài kho nội bộ.",
    keywords: ["RAGAS", "ARES", "evaluation", "golden set", "qrels", "LLM-as-judge", "relevance@6", "DSPy"],
    seedSources: [
      { title: "RAGAS: Automated Evaluation of Retrieval Augmented Generation", doi: "10.48550/arXiv.2309.15217", why: "Bộ metric LLM-based phổ biến nhất — faithfulness/context precision." },
      { title: "ARES: Automated Evaluation of Retrieval-Augmented Generation Systems", doi: "10.48550/arXiv.2311.09460", why: "Đánh giá tự động có chuẩn hoá theo domain — đối trọng RAGAS." },
      { title: "DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines", doi: "10.48550/arXiv.2310.03714", why: "Tối ưu pipeline theo metric — hướng 'biến đánh giá thành trễ tối ưu'." },
    ],
    milestones: [
      { name: "So sánh 3 trường phái đánh giá", target: "T+1 tuần", done: false },
      { name: "Kể chuyện dựng golden set + shadow mode thật", target: "T+2 tuần", done: false },
    ],
  }),
]

async function main() {
  const runId = await logAgentRun({
    agentRole: "lead",
    action: "seed_series_projects",
    resultSummary: `Nạp ${proposals.length} đề tài series RAGS-00…12 vào Cổng 1 (kế hoạch docs/SERIES-RAG-SYSTEMS.md)`,
  })
  const ids = await insertCharters(proposals, runId)
  console.log(`Đã tạo ${ids.length}/${proposals.length} đề tài (code trùng đã bỏ).`)
  const count = await db.project.count({ where: { code: { startsWith: "RAGS-" } } })
  console.log(`Tổng đề tài RAGS-* trong DB: ${count}`)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
