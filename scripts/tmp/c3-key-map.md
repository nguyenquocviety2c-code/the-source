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

## ĐỢT 4 — RÀ SOÁT BIÊN TẬP VIÊN TOÀN VĂN (11/12/2026, sau khi TB yêu cầu hoàn đủ 6 đợt)

- Tỷ lệ giữ nguyên liệu (c3-r4-retention.mjs, 2 thước đo): ch1 54,2% (toàn bộ)/77,5% (core),
  ch2 46,7%/62,6%, ch3 21,7%/27,9% → đợt 5 mục tiêu ~46% thước toàn bộ ≈ 8.530 từ body
  (hiện 4.023 → cần +~4.500). Lưu ý: ch1 thực đo 54,2%, ch2 46,7% — "≈46%" là mốc ch2.
- Worklist khôi phục: **c3-r4-restore-candidates.md** — 27 mục theo 7 bài gốc, ưu tiên
  C/V/T, đích danh ~+3.200 từ, phần bù còn lại giãn chiều sâu các đoạn nén.
- Rà 48 con số (c3-r4-numcheck.mjs): **2 lỗi số học kế thừa từ nguồn + 1 diễn đạt — đã vá DB**
  (c3-r4-patch.mjs, body 4.019 → 4.023 từ, 84 trích dẫn không đổi, verify đạt):
  1. §3.2 1/3+1/5+1/8≈0.608 (sai; =0,658, lập luận chỉ đúng khung k=60) → viết lại khung k:
     1/63+1/65+1/68 ≈ 0,046 > 1/61 ≈ 0,016.
  2. §3.6 "9.5% accuracy drop" mâu thuẫn nội bộ nguồn (0.385→0.352 = 8,6%) → "8.6% MRR drop".
  3. §3.6 O(n×m) "in query and document count" → "in query length and document count".
- Chuyển tiếp ch2↔ch3 ↔ ch3→ch4 khớp tiêu đề ch4 thực tế; hành văn sạch.
- **Đánh dấu cho đợt 5**: bandit-rag + gov-scheme = 2 nguồn mới ch3, TB duyệt biểu [81]+[82].
  Lưu ý gov-scheme HIỆN LÀ [87] TRONG KHỐI CH4 (ch4 hoàn tất đợt trước đã trích) → đợt 5
  chuyển mục về khối ch3, dồn khối ch4: [81]-[95] → [83]-[97], đồng bộ body/appendix ch4.
  STAR-RAG = [6], KG-Anchored RAG = [41] đã có trong sách → mục 1.3 khôi phục tái dùng số cũ.

## ĐỢT 5 — RÀ SOÁT MỞ RỘNG, ĐÃ GHI DB (11/12/2026, script c3-r5-finalize.ts)

Body giãn nở **4.023 → 8.133 từ** (worklist 27 mục c3-r4-restore-candidates.md khôi phục hết +
giãn chiều sâu 5 khu A1/A2/A4/A5/A7; nguyên liệu đáng giữ đã hết — TB chỉ thị: chiều sâu là
trọng tâm, không chẩn độ dài). Tỷ lệ giữ nguyên liệu (c3-r5-retention.mjs): **43,9%** thước
toàn bộ (ch1 54,2% · ch2 46,7%) · **56,5%** thước core (ch2 62,6%) — sai số 2 điểm so mốc
46% trong phạm vi chấp nhận của đợt 4. Trích dẫn: 192 lượt (34 nhóm gộp), 44 nguồn duy nhất.

**Bảng số đã chốt đợt 5 (toàn sách [1]-[96] liên tục, 96 mục):**
- KHỐI CH3 = [55]-[82]: 26 mục cũ [55]-[80] giữ nguyên + **bandit-rag=81** (AAAI 2025, DOI
  10.1609/aaai.v39i12.33380) + **gov-scheme=82** (arXiv 2026 — mốc CHUYỂN từ khối ch4 [87]).
  Trích mới: [81] §3.2 (giới hạn tĩnh/non-stationary) + §3.3 (hướng nghiên cứu bandit);
  [82] §3.2 (biến thể: lexical exact-match / semantic conceptual) + §3.5 (multilingual frontier).
  STAR-RAG [6] + KG-Anchored RAG [41] tái dùng ở §3.2 cuối.
- KHỐI CH4 dồn: [81]-[86] +2 → [83]-[88]; gov-scheme [87]→[82] (mục + chú giải về khối ch3);
  [88]-[95] +1 → [89]-[96]. Áp map MỘT lần qua mọi nhóm [n, m] giữ thứ tự xuất hiện
  (ví dụ [92, 24]→[94, 24]; [82, 3]→[84, 3]; [87] trong body ch4 → [82] tái dùng).
  Lưu ý: ước tính đợt 4 "→[83]-[97], tổng 97 mục" sai — gov rời khối nên tổng đúng = **96**,
  khối ch4 = [83]-[96] (14 mục, [89] không trống). Đã rollback lần chạy sai (c3-r5-rollback.ts)
  rồi ghi lại đúng.
- Appendix: khối ch3 28 chú giải (+2 mới theo c3-r5-annotations.md); khối ch4 14 chú giải dồn số,
  chú giải gov-scheme chuyển khối ch3.

**ĐÃ GHI DB (4 section):** body:da3926a2 8.133 từ · references 96 mục liên tục [1]-[96]
(khối ch3 28 mục [55]-[82] · khối ch4 14 mục [83]-[96]) · body:cfbc638f dồn số toàn bộ
(87 trích, [82] gov tái dùng, không còn [81]-[95] cũ) · appendix 28+14 chú giải khớp mục.
**Kiểm chứng c3-r5-verify.mjs ĐẠT HẾT:** đánh số liên tục 1-96 không trùng thiếu, gov-scheme
1 mục duy nhất, không trích treo 2 chương, mọi chú giải khớp mục References, render marked sạch,
không dấu Việt/CJK (Σ× ký tự toán hợp lệ giữ từ đợt 1-3).

Tư liệu đợt 5: c3-r5-draft.md (bản thảo giãn nở) · c3-r5-part1/2/3.md (viết theo phần) ·
c3-r5-annotations.md (2 chú giải mới) · c3-r5-finalize.ts (script chốt + map dồn + guard
idempotent) · c3-r5-rollback.ts (đã dùng 1 lần khi phát hiện map +2 sai) · c3-r5-verify.mjs
(kiểm chứng tổng thể 8 bước) · c3-r5-retention.mjs/.txt (đo tỷ lệ) · c3-r5-dump.ts + dump
c3-r5-ch3-body/ch4-body/refs/appendix (trạng thái trước ghi).

## ĐỢT 6 — CHỐT CHƯƠNG (11/12/2026, TB chỉ thị bỏ xuất bản thử PDF/EPUB đợt này)

Kiểm chứng tổng thể cuối:
- c3-r5-verify.mjs (8 bước) ĐẠT HẾT: References 96 mục liên tục [1]-[96] (khối ch1 31 [1-31]
  · ch2 23 [32-54] · ch3 28 [55-82] · ch4 14 [83]-[96], không trùng); gov-scheme 1 mục duy nhất
  [82] + bandit-rag [81] ở khối ch3; body ch3 192 trích + body ch4 87 trích không treo, không
  vượt khối; 28+14 chú giải khớp mục; render marked sạch; không ký tự Việt/CJK.
- c3-r6-heading-check.mjs (thay soi bản in): 9 mục 3.1-3.9 liền mạch đúng thứ tự, 8.133 từ,
  0 placeholder {{}} sót, 34 nhóm gộp [n, n] — khớp đợt 5.
- App stats (route /manuscript, pm2 online): **33.190 từ đã biên tập / 7 mục / 5 chương chờ**
  (totalWords 154.180 · editedPages 111).
- Theo chỉ thị TB: KHÔNG xuất bản thử PDF/EPUB đợt này — kiểm cấu trúc qua DB thay route export.
- Commit "rà soát chương 3" (gộp tư liệu đợt 4-6: c3-r4-* 9 tệp + c3-r5-* 18 tệp +
  c3-r6-heading-check.mjs + key-map c3/c4 cập nhật dồn số) → push public + mirror + backup private.

**CHƯƠNG 3 HOÀN TẤT 6/6 ĐỢT** (đợt 1 biên tập · đợt 2 chốt số · đợt 3 kiểm xuất + lưu kho ·
đợt 4 rà biên tập viên toàn văn · đợt 5 rà soát mở rộng · đợt 6 chốt chương).
