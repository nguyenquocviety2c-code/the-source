## Chapter 4 — Retrieval Units & Contextual Embeddings

This chapter followed the stream one step further back than the earlier chapters did: to the pieces it is made of. Retrieval units were walked across their whole spectrum — documents, digests, chunks, propositions — and then repaired in place, with late chunking, contextual embeddings and context augmentation, before widening to long-context lecture units, prompt-based memory, and the page itself as multimodal evidence. This appendix preserves the research foundation beneath that narrative: an annotated guide to the sources this chapter introduced into the book's bibliography, keyed to the numbered entries in the References section, followed by the datasets, metrics, and implementation parameters the underlying studies used. Sources this chapter shares with earlier chapters are annotated there.

### Annotated sources

**[81] Topology Hub Optimal Transport: Eliminating Long Context Dilution at Flash Speed.** The dilution anchor of the chapter: this work replaces dense attention matrices with hub-and-spoke linear computation via optimal transport, attacking the long-context-dilution failure directly — the named failure mode of document-scale retrieval, and the infrastructure the segmentation ledger assigns to extreme length.

**[82] MegaRAG: Multimodal Knowledge Graph-Based Retrieval Augmented Generation.** The hybrid-unit citation at the coarse end of the spectrum: multimodal knowledge-graph retrieval that combines document-level context with structured representation — the source for the document side's multi-hop and emerging-domain advantages, and for the two-sidedness of the hallucination evidence between structured and contextual grounding.

**[83] Improving TCM question answering through tree-organized self-reflective retrieval with LLMs.** The hierarchical-domain exhibit: Traditional Chinese Medicine, where taxonomic knowledge rewards graph units by roughly 30% over document retrieval — the chapter's cleanest case that unit choice is a property of the domain's knowledge structure, not a universal ranking.

**[84] Decision Columns as an Index: Interpretable Embeddings for Explainable Entity Matching and Search.** The explainability dividend of fine-grained units: interpretable embeddings that make the retrieved unit's relationship to the query inspectable — the audit surface the proposition section argues chunk retrieval never offered.

**[85] From RAG to Memory: Non-Parametric Continual Learning for Large Language Models.** The re-embedding-bottleneck citation of the late-chunking section: the non-parametric continual-learning line that keeps knowledge outside weights, and the source for the cost of re-embedding whole collections as repositories update — the exact bottleneck late chunking removes.

**[86] RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval.** The ancestry of contextual retrieval: recursively built abstractive summaries at several granularities, so retrieval sees an explicit picture of the whole a chunk came from — the technique behind the chapter's headline 49-67% failure-rate reduction, and the bridge Chapter 5 crosses in full.

**[87] Hybrid Retrieval for Government Scheme Search in English and Marathi.** The bilingual demonstration of hybrid contextual scoring: citizens' everyday language against administrative register across two languages, bridged by BM25 plus contextual embeddings — the evidence that contextual scoring is a register-gap repair as much as a semantics repair.

**[88] MedRAG: Enhancing Retrieval-augmented Generation with Knowledge Graph-Elicited Reasoning for Healthcare Copilot.** The domain axis of context augmentation in medicine: terminology that shifts meaning with clinical scenario, patient history and anatomical location, resolved by ontology-elicited reasoning — the design behind healthcare copilots that retrieve by clinical meaning rather than lexical accident.

**[89] Knowledge Graph-Guided Retrieval Augmented Generation.** The graph-guided companion citation for domain-aware augmentation: retrieval guided by knowledge-graph structure, supplying the contextual signals flat embedding chains miss in specialized domains.

**[90] A Hybrid Semantic Question Answering System for the History of Sumedang Larang: Integrating Retrieval-Augmented Generation, Knowledge Graph, and Ontology.** The temporal-axis exhibit for historical corpora: a fragmented historical record queried across centuries, where temporal context in the embedding chain decides which period's meaning of a concept the retrieval returns.

**[91] Construction of intelligent decision support systems through integration of retrieval-augmented generation and knowledge graphs.** The context-integration citation: decision-support systems built on RAG and knowledge graphs, where contextual awareness is the measured improvement — and the source for the partial cost recovery of context-augmented re-embedding through better query-time selectivity.

**[92] Effective Long-Context Scaling of Foundation Models.** The long-context foundation citation: context-window scaling with diminishing returns — the evidence that the planning-horizon problem is structural, not a capacity problem that will age out — and the source for the LongRAG line's information-loss, multi-step and document-analysis gains.

**[93] MIRIX-2.0: Multi-Agent Memory System.** The memory-as-unit anchor: long-term memory that lets agents stay consistent and reuse what worked — parametric consolidation loses details, keeping every record leaves a growing store to search — the trade MemoRAG-style prompt memory sits on, with the 58% personality-consistency and 70% retention-distillation findings.

**[94] Embodied-Harness: Towards Recursive Self-Improvement for Robotic Manipulation.** The experience-reuse exhibit: dual-agent robotic manipulation with memory organization and self-improvement — the 41% success-rate gain from recognizing and transferring patterns across contexts rather than replaying memorized solutions.

**[95] DyCraft: An Agentic System for Long-Horizon 4D Scene Generation.** The long-horizon synthesis exhibit: coherent animation sequences maintaining physical consistency across extended horizons — the generative-side evidence that lecture-plus-memory hybrid units pay 38% on tasks combining precision with long-horizon planning.

### Datasets and evaluation metrics

**Unit-comparison benchmarks.** The spectrum studies ran on multi-hop and factoid suites — HotpotQA, 2WikiMultihopQA, FEVER — with medical and technical domain sets for the clinical and manufacturing claims, measuring exact match, F1, token consumption, response time, and context-window utilization alongside answer accuracy, so the cost claims and accuracy claims ride the same experiments.

**Context-preservation instruments.** The late-chunking and segmentation studies introduced cross-chunk semantic-relationship preservation (contextual coherence scores) as a primary metric — the quantity the field still lacks standard benchmarks for, with context-preservation and proposition-alignment scores named but not yet standardized.

**Failure-rate methodology.** The contextual-retrieval headline (49-67%) was measured on before/after benchmarks with failure defined operationally — the system's inability to retrieve at least one relevant chunk for a query — a definition that makes the number about recall floor, not ranking quality.

**Multimodal retrieval instruments.** The page-as-evidence studies evaluated on paired document-image and query benchmarks, with layout-preservation indices (how much of the page's structure the representation keeps), error-propagation rates (cascade failures per OCR pipeline), and knowledge-graph-integration scores (retrieval improvement with structured augmentation).

**Long-horizon accounting.** The long-unit studies measured consistency and reuse — personality-consistency rates across sessions, experience-reuse efficiency, failure-attribution accuracy (63% for sophisticated architectures against 89% for baselines) — alongside compute, with both families degrading past 100K tokens and lecture hierarchies diminishing past roughly 50K.

**Cost metrics throughout.** Token consumption per query, API cost, storage (including the doubled storage of dual-level embeddings), re-embedding premiums (30-50% for context augmentation), data-transfer reduction (up to 80% for structured units), and operational cost (40-60% for digest-based operation on repeated queries) — the ledger the chapter keeps insisting unit choice is inseparable from.
