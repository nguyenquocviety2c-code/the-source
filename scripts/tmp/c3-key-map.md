# C3 KEY MAP — {{key}} → nguồn (đợt 1 biên tập, 10/12/2026)

Bản thảo: scripts/tmp/ch3-merged-draft.md · Chương 3 "Fusion & Rerank — Merging Retrieval
Streams" (chapterId da3926a2-b18c-4be0-938e-ad0a3c7010e0) · 4.017 từ · 84 trích dẫn
· 40 nguồn duy nhất (14 tái dùng [1]-[54] + 26 nguồn mới chờ đánh số từ [55]).

## TÁI DÙNG (đã có trong References sách — giữ số cũ)

| key | số | nguồn |
|---|---|---|
| simple-effective | [3] | Simple Is Effective: The Roles of Graphs and LLMs in KG-Based RAG — ICLR/arXiv (2024) |
| communitykg | [5] | CommunityKG-RAG — arXiv (2024) |
| enterprise-kg | [8] | KG-based RAG on enterprise knowledge graphs (2026) DOI 10.18419/opus-18226 |
| domain-specific-tf | [17] | Domain-Specific RAG Using Vector Stores, KGs, Tensor Factorization — ICMLA (2024) |
| tagrag | [10] | TagRAG — Findings of ACL (2026) |
| tog-2 | [12] | Think-on-Graph 2.0 — arXiv (2024) |
| mkg-rag | [15] | mKG-RAG — SIGIR (2025) |
| mmrag | [18] | mmRAG — Int. Workshop on the Semantic Web (2025) |
| cobbleai | [22] | CobbleAI — Academia AI and Applications (2026) |
| temporal-causal | [28] | Respecting Temporal-Causal Consistency — EACL (2025) |
| beyond-leaderboard | [29] | Beyond the Leaderboard — arXiv (2026) |
| hybridrag | [43] | HybridRAG — ICAIF (2024) |
| iot-compliance | [44] | IoT Device Security Compliance — ISI (2025) |
| pseudoact | [49] | PseudoAct — arXiv (2026) |

## NGUỒN MỚI (chờ đánh số từ [55] theo thứ tự xuất hiện — đợt 2 sẽ chốt)

| key | nguồn |
|---|---|
| rrf-ukr | МОДИФІКАЦІЯ МЕТОДУ RECIPROCAL RANK FUSION ДЛЯ ПОЛІПШЕННЯ РЕЗУЛЬТАТІВ ГІБРИДНОГО ПОШУКУ — INFORMATION TECHNOLOGY AND SOCIETY (2025) DOI 10.32689/maup.it.2025.2.2 |
| rank-fusion-distributions | A rank fusion approach based on score distributions for prioritizing relevance assessments — Information Fusion (2018) DOI 10.1016/j.inffus.2017.04.001 |
| clinical-sparse-dense | Sparse-Dense Fusion with RRF for Hallucination-Mitigated Clinical Knowledge Retrieval — IJDDT (2026) DOI 10.25258/ijddt.16.59s.94 |
| cancer-centrality | Abstract A022: Agentic AI–Driven KG Centrality with RRF for Cancer Driver Genes — Clinical Cancer Research (2026) DOI 10.1158/1557-3265.d32026-a022 |
| de-tardis | De-TarDis: Decoy-Target Discovery Database — IJAEPS (2026) DOI 10.7240/jeps.1834505 |
| wrrf-recommender | A Study of the Impact of the Weighted RRF Method on Recommender Systems — Наука і техніка сьогодні (2026) DOI 10.52058/2786-6025-2026-3(57)-1865-1879 |
| talk2doc | Talk2Doc: A Patient Q&A system — ICIC Poster Vol. (2025) DOI 10.65286/icic.v21i4.47743 |
| trirag | Extending TriRAG — Int. Journal of Semantic Computing (2025) DOI 10.1142/s1793351x25450023 |
| fmea-kg | KG enhanced RAG for failure mode and effects analysis — J. Industrial Information Integration (2025) DOI 10.1016/j.jii.2025.100807 |
| ayurvedic | RAG and Knowledge Graphs for Intelligent Ayurvedic Chatbots — SISCON (2025) DOI 10.1109/siscon66686.2025.11409308 |
| skinmind | SkinMind: Agentic RAG with Human-Inspired Graph Probing — Hugging Face Papers (2026) |
| tutoring-mkg | Intelligent tutoring system with multimodal KGs — Frontiers in Computer Science (2026) DOI 10.3389/fcomp.2026.1777749 |
| graphs-llms-agents | Integrating graphs, LLMs, and agents: Reasoning and retrieval — Information Fusion (2027) DOI 10.1016/j.inffus.2026.104586 |
| conscious-mind | Probing the "Conscious" Mind: Selective Access and Global Workspace in VLMs — arXiv (2026) |
| hybrid-regional | Evaluasi Hybrid Retrieval Berbasis RRF (regulation documents) — Prosiding SNI Bela Negara (2026) DOI 10.33005/santika.v6i1.1233 |
| bm25-e5-rrf | Comparing BM25, Multilingual-E5, and RRF for RAG — J. Applied Informatics and Computing (2026) DOI 10.30871/jaic.v10i5.14174 |
| bias-unfairness | Bias and Unfairness in ML Models: A Systematic Review — BDCC (2023) DOI 10.3390/bdcc7010015 |
| ai-governance | AI governance: a systematic literature review — AI and Ethics (2025) DOI 10.1007/s43681-024-00653-w |
| doc-graphrag | Document GraphRAG (manufacturing) — Electronics (2025) DOI 10.3390/electronics14112102 |
| tor-rag | ToR-RAG: Tree-of-Retrieval RAG — J. Korea Society of Computer and Information (2025) DOI 10.9708/jksci.2025.30.10.023 |
| memfolder | MemFolder: Structure-Guided Memory Folding — arXiv (2026) |
| hive-mem | HiVe-Mem: Interleaving Horizontal Memory Expansion and Vertical Evidence Composition — Hugging Face Papers (2026) |
| schema-matching | KG-based RAG for Schema Matching — Hugging Face Papers (2026) |
| minimax | MiniMax-01: Scaling Foundation Models with Lightning Attention — arXiv (2025) DOI 10.48550/arxiv.2501.08313 |
| infrarsi | InfraRSI: Recursive Self-Improvement for Training Infrastructure — Hugging Face Papers (2026) |

## NGUỒN CÓ TRONG BÀI GỐC NHƯNG CHƯA ĐƯỢC TRÍCH ĐỢT 1
(ứng viên khôi phục ở đợt 5 — rà soát mở rộng, khuôn ch2 +9):
- bandit-rag — Adapting to Non-Stationary Environments: Multi-Armed Bandit Enhanced RAG on KGs — AAAI (2025) DOI 10.1609/aaai.v39i12.33380
- gov-scheme — Hybrid Retrieval for Government Scheme Search in English and Marathi — arXiv (2026)
- bandit + 2 nguồn trùng-bên-trên (Simple-is-Effective xuất hiện 2 lần trong 2 bài; Think-on-Graph
  xuất hiện 2 lần) — dedupe khi ghép References.

## ĐỢT 2 — ĐÃ CHỐT ĐÁNH SỐ (11/12/2026, script c3-finalize-manuscript.ts)

26 nguồn mới đánh [55]-[80] theo thứ tự xuất hiện đầu tiên trong bản thảo:
rrf-ukr=55 · rank-fusion-distributions=56 · clinical-sparse-dense=57 · cancer-centrality=58 ·
de-tardis=59 · shoeprint=60 · talk2doc=61 · ayurvedic=62 · trirag=63 · fmea-kg=64 · skinmind=65 ·
wrrf-recommender=66 · tutoring-mkg=67 · graphs-llms-agents=68 · conscious-mind=69 ·
hybrid-regional=70 · bm25-e5-rrf=71 · bias-unfairness=72 · ai-governance=73 · doc-graphrag=74 ·
tor-rag=75 · hive-mem=76 · memfolder=77 · minimax=78 · schema-matching=79 · infrarsi=80.

ĐÃ GHI DB: body:da3926a2 = 4.019 từ (84 trích dẫn → [n], 14 nhóm [n, n] theo quy ước sách) ·
References +26 mục [55]-[80] dưới khối "## Chapter 3 — Fusion & Rerank — Merging Retrieval
Streams" (tổng toàn sách 80 mục, liên tục không trùng) · Appendix +2.117 từ (26 chú giải
+ datasets/metrics). Kiểm chứng: c3-final-verify.mjs đạt hết (không trích treo, 26 chú giải
khớp 26 mục, render sạch, không ký tự Việt/CJK lẫn).

## ĐỢT 3 — KIỂM CHỨNG XUẤT BẢN + LƯU KHO (11/12/2026)

Xuất bản thử qua app (route /api/books/:id/export):
- PDF 6,6 MB (13,5s): mục lục + Chương 3 hiện 1 mục liền mạch, đủ 9 mục 3.1-3.9, trích dẫn
  [55]-[80] + nhóm gộp [62, 63, 64, 44]/[74, 75] đúng, khối References ch3 + Appendix ch3
  (3 heading "Annotated sources" ch1/ch2/ch3) đúng vị trí.
- EPUB 12,4 MB (2,9s): HTTP 200.
Commit tư liệu + push 2 repo public + backup private (xem git log commit "đợt 1-3").
