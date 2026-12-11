# C4 KEY MAP — {{key}} → nguồn (đợt 1 biên tập, 11/12/2026)

Bản thảo: scripts/tmp/ch4-merged-draft.md · Chương 4 "Retrieval Units & Contextual Embeddings"
(chapterId cfbc638f-4c75-4655-ac7c-aaf5c4bce555) · 3.543 từ · 87 trích dẫn · 42 nguồn duy nhất
(27 tái dùng [1]-[80] + 15 nguồn mới chờ đánh số từ [81]).

Chỉ thị TB khi phê duyệt chương 3 (11/12): KHÔNG chẩn độ dài theo chương khác — nội dung
đầy đủ về chiều sâu là trọng tâm. Chương 4 hợp nhất 9 bài (21.434 từ core), giữ toàn bộ
số liệu/mécanisme đặc thù; độ dài (3.543 từ) do nội dung quyết định.

## TÁI DÙNG (đã có trong References sách — giữ số cũ, đã đối chiếu)

| key | số | nguồn |
|---|---|---|
| kg-survey | [1] | A Survey of Knowledge Graph Enhanced RAG — IEEE ICEI (2025) |
| simple-effective | [3] | Simple Is Effective — ICLR/arXiv (2024) |
| communitykg | [5] | CommunityKG-RAG — arXiv (2024) |
| star-rag | [6] | STAR-RAG — Electronics (2026) |
| tog-2 | [12] | Think-on-Graph 2.0 — arXiv (2024) |
| truthfulrag | [13] | TruthfulRAG — AAAI (2025) |
| mkg-rag | [15] | mKG-RAG — SIGIR (2025) |
| incentivizing | [20] | Incentivizing Self-Learning via RL — HF Papers (2026) |
| sparse-read | [21] | Read Less, Solve More (SparseRead) — HF Papers (2026) |
| cobbleai | [22] | CobbleAI — Academia AI and Applications (2026) |
| memonce | [23] | MemOnce — arXiv (2026) |
| agentic-reasoning-survey | [24] | A Survey of Agentic Reasoning — arXiv (2026) |
| pilotrl | [25] | PilotRL — arXiv (2025) |
| beyond-leaderboard | [29] | Beyond the Leaderboard — arXiv (2026) |
| customer-service-qa | [32] | KG-RAG for Customer Service QA — SIGIR (2024) |
| llm-agents-qa-survey | [36] | A Survey of LLM Agents for QA — arXiv (2025) |
| frag | [37] | FRAG — ACL (2025) |
| icecet | [38] | Enhancing RAG Systems with KGs — ICECET (2024) |
| recap | [39] | ReCAP — NeurIPS (2025) |
| hybridrag | [43] | HybridRAG — ICAIF (2024) |
| iot-compliance | [44] | IoT Device Security Compliance — ISI (2025) |
| talk2doc | [61] | Talk2Doc — ICIC Poster (2025) |
| trirag | [63] | Extending TriRAG — IJSC (2025) |
| skinmind | [65] | SkinMind — HF Papers (2026) |
| doc-graphrag | [74] | Document GraphRAG — Electronics (2025) |
| tor-rag | [75] | ToR-RAG — JKSCI (2025) |
| hive-mem | [76] | HiVe-Mem — HF Papers (2026) |
| memfolder | [77] | MemFolder — arXiv (2026) |
| schema-matching | [79] | KG-based RAG for Schema Matching — HF Papers (2026) |

Tổng: 27 nguồn tái dụng (iot-compliance [44] trích ở §4.5; truthfulrag [13] và memonce [23]
nằm trong bài gốc nhưng KHÔNG trích trong bản thảo hợp nhất — không đưa vào).

(Đối chiếu đợt 2 sẽ kiểm từng số trước khi ghi DB.)

## NGUỒN MỚI (chờ đánh số từ [81] theo thứ tự xuất hiện — đợt 2 chốt)

| key | nguồn |
|---|---|
| topology-hub | Topology Hub Optimal Transport: Eliminating Long Context Dilution at Flash Speed — arXiv (2026) |
| megarag | MegaRAG: Multimodal Knowledge Graph-Based Retrieval Augmented Generation — ACL (2026) DOI 10.18653/v1/2026.acl-long.2218 |
| tcm-qa | Improving TCM question answering through tree-organized self-reflective retrieval with LLMs — Frontiers in Medicine (2026) DOI 10.3389/fmed.2026.1752778 |
| decision-columns | Decision Columns as an Index: Interpretable Embeddings for Explainable Entity Matching and Search — arXiv (2026) |
| from-rag-to-memory | From RAG to Memory: Non-Parametric Continual Learning for Large Language Models — arXiv (2025) |
| raptor | RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval — arXiv (2024) |
| gov-scheme | Hybrid Retrieval for Government Scheme Search in English and Marathi — arXiv (2026) |
| medrag | MedRAG: Enhancing RAG with Knowledge Graph-Elicited Reasoning for Healthcare Copilot — WWW (2025) DOI 10.1145/3696410.3714782 |
| kg-guided | Knowledge Graph-Guided Retrieval Augmented Generation — NAACL (2025) DOI 10.18653/v1/2025.naacl-long.449 |
| sumedang | A Hybrid Semantic QA System for the History of Sumedang Larang — ICoSEIT (2025) DOI 10.1109/icoseit67010.2025.11290830 |
| decision-support | Construction of intelligent decision support systems through integration of RAG and knowledge graphs — Scientific Reports (2025) DOI 10.1038/s41598-025-19257-3 |
| long-context-scaling | Effective Long-Context Scaling of Foundation Models — NAACL (2024) DOI 10.18653/v1/2024.naacl-long.260 |
| mirix2 | MIRIX-2.0: Multi-Agent Memory System — HF Papers (2026) |
| embodied-harness | Embodied-Harness: Towards Recursive Self-Improvement for Robotic Manipulation — arXiv (2026) |
| dycraft | DyCraft: An Agentic System for Long-Horizon 4D Scene Generation — HF Papers (2026) |

## NGUỒN CÓ TRONG BÀI GỐC NHƯNG KHÔNG TRÍCH (đệm/ngoài trọng tâm)

- Tree-Ising (HF Papers) — chỉnh sửa mô hình bit-level, ngoài chủ đề đơn vị truy xuất
- Inhomogeneous Cutoff Regularization of Loops in Cosmological Correlators — vật lý hạt
- Ordinal Date and Tree Diameter … Swallow-Tailed Kite Nest Survival — sinh thái chim
- Scaling inference with remote-sensing foundation models — viễn thám
- Rank-Order Correlation-Based Feature Vector Context Transformation (2018) — LTR cũ
- Enhancing clinical reasoning … scaling laws medical LLMs — huấn luyện y khoa
- The Value of Thinking: zero-or-T reasoning — quyết định khi-nào-reason, ngoài phạm vi
- Risk-Controlled Test-Time Adaptation for VLA Models — không được trích trong thân bài gốc

(Ứng viên rà soát mở rộng sau nếu TB yêu cầu — đối chiếu khuôn ch3: 2 ứng viên bandit-rag/gov-scheme;
chương 4 đã dùng gov-scheme, bandit-rag vẫn còn ứng viên chung.)

## ĐỢT 2 — ĐÃ CHỐT ĐÁNH SỐ (11/12/2026, script c4-finalize-manuscript.ts)

15 nguồn mới đánh [81]-[95] theo thứ tự xuất hiện đầu trong bản thảo:
topology-hub=81 · megarag=82 · tcm-qa=83 · decision-columns=84 · from-rag-to-memory=85 ·
raptor=86 · gov-scheme=87 · medrag=88 · kg-guided=89 · sumedang=90 · decision-support=91 ·
long-context-scaling=92 · mirix2=93 · embodied-harness=94 · dycraft=95.
(Đối chiếu trước khi ghi: 27 số tái dùng khớp tiêu đề References hiện có — script throw nếu lệch.)

ĐÃ GHI DB: body:cfbc638f = 3.543 từ (87 trích dẫn → [n], 14 nhóm [n, n]) · References +15 mục
[81]-[95] (toàn sách 95 mục, liên tục 1-95, không trùng thiếu) · Appendix +1.099 từ (15 chú
giải + 6 nhóm datasets/metrics). Kiểm chứng c4-final-verify.mjs đạt hết: 42 số trích đều có
mục, 15 nguồn mới đều được trích, render sạch, không ký tự Việt/CJK lẫn.

## ĐỢT 3 — KIỂM CHỨNG XUẤT BẢN (11/12/2026)

Xuất qua app route /api/books/:id/export: PDF 5,5 MB (11,6s) — mục lục + Chương 4 hiện 1 mục
liền mạch, đủ 9 mục 4.1-4.9, trích dẫn [81]/[95] có mặt, khối References ch4 + chú giải
appendix ([86] RAPTOR) đúng vị trí; EPUB 10,4 MB (2,8s) HTTP 200. App stats sau đợt:
28.907 từ đã biên tập / 7 mục đã biên tập / 5 chương chờ (ch5-ch9).

## ĐỢT 5 CH3 — BỊ DỒN SỐ DO ĐỢT 5 CHƯƠNG 3 (11/12/2026, script c3-r5-finalize.ts)

Ch3 rà mở rộng thêm 2 nguồn vào khối ch3 (bandit-rag [81] + gov-scheme [82] — gov chuyển
MỤC THAM CHIẾU + chú giải về khối ch3 vì ch3 là nơi xuất hiện đầu) → toàn sách còn **96 mục
liên tục [1]-[96]**, khối ch4 dồn còn 14 mục **[83]-[96]**. Bảng số MỚI của khối ch4 trong DB:

| nguồn | số cũ | số MỚI |
|---|---|---|
| topology-hub | [81] | **[83]** |
| megarag | [82] | **[84]** |
| tcm-qa | [83] | **[85]** |
| decision-columns | [84] | **[86]** |
| from-rag-to-memory | [85] | **[87]** |
| raptor | [86] | **[88]** |
| gov-scheme | [87] | **[82]** (tái dùng — mốc đã ở khối ch3) |
| medrag | [88] | **[89]** |
| kg-guided | [89] | **[90]** |
| sumedang | [90] | **[91]** |
| decision-support | [91] | **[92]** |
| long-context-scaling | [92] | **[93]** |
| mirix2 | [93] | **[94]** |
| embodied-harness | [94] | **[95]** |
| dycraft | [95] | **[96]** |

Đồng bộ đã ghi DB: body:cfbc638f dồn mọi trích theo map trên (map MỘT lần qua, giữ thứ tự
nhóm gộp — vd [74, 83]→[74, 85], [92, 24]→[93, 24], [24, 95]→[24, 96], [82, 3]→[84, 3]);
References khối ch4 dồn + xóa dòng gov-scheme; Appendix khối ch4 dồn 14 chú giải, chú giải
gov-scheme chuyển về khối ch3. Kiểm chứng c3-r5-verify.mjs: body ch4 87 trích không treo,
[82] gov tái dùng đúng, mọi chú giải khớp mục. Chi tiết đầy đủ: c3-key-map.md mục ĐỢT 5.
27 số tái dùng [1]-[80] của ch4 KHÔNG đổi.
