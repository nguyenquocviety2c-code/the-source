## Chapter 1 — The RAG Evolution Map

This chapter synthesised five research threads into one continuous narrative of how retrieval-augmented generation outgrew its earliest pipeline form. This appendix preserves the research foundation beneath that narrative: an annotated guide to the chapter's sources, keyed to the numbered entries in the References section of this book, followed by the datasets, metrics, and implementation parameters that the underlying studies used.

### Annotated sources

**[1] A Survey of Knowledge Graph Enhanced Retrieval-Augmented Generation.** The survey that anchors the chapter's opening. It establishes the foundational problem of RAG — the static nature of LLM knowledge and hallucination in high-stakes applications — and provides a thorough analysis of the evolution from basic text retrieval to sophisticated knowledge-graph integration, identifying the field's key challenges and opportunities.

**[2] Graph RAG: Enhancing Retrieval-Augmented Generation with Knowledge Graphs.** A journal-length examination of how knowledge graphs enhance retrieval-augmented generation, with practical implementations and performance metrics across application domains — evidence that graph structure was a measurable improvement rather than a niche refinement.

**[3] Simple Is Effective: The Roles of Graphs and Large Language Models in Knowledge-Graph-Based Retrieval-Augmented Generation.** The chapter's counterpoint on complexity: it demonstrates the complementary roles of graphs and large language models in knowledge-graph-based RAG, showing that even simple graph structures can significantly improve retrieval effectiveness when properly integrated with LLM capabilities.

**[4] StructuGraphRAG: Structured Document-Informed Knowledge Graphs for Retrieval-Augmented Generation.** Constructs structured document-informed knowledge graphs for more effective retrieval-augmented generation, aimed at complex reasoning tasks that require both structured and unstructured knowledge.

**[5] CommunityKG-RAG: Leveraging Community Structures in Knowledge Graphs for Advanced Retrieval-Augmented Generation in Fact-Checking.** A zero-shot framework that overcomes early RAG's habit of ignoring entity relationships by integrating community structures from knowledge graphs — producing context-rich fact-checking that identifies and verifies claims across multiple sources.

**[6] STAR-RAG: Structure-Aware Graph Retrieval for Retrieval-Augmented Generation on Knowledge Graphs.** Addresses the noisy multi-hop retrieval of early KG-RAG systems with a structure-aware framework that coordinates semantic and topological information for candidate scoring. It identifies weakly relevant relations in multi-hop graph expansions; the reported evaluation measures a 28% improvement in answer accuracy while reducing computational overhead by 22%.

**[7] From vectors to knowledge graphs: A comprehensive analysis of modern retrieval-augmented generation architectures.** The comprehensive review of the field's architectural evolution from vector-based systems to knowledge-graph implementations, with detailed analysis of how structural choices affect system performance across domains — the map on which this book's early chapters are drawn.

**[8] Knowledge graph-based retrieval-augmented generation on enterprise knowledge graphs.** The reality check on transfer: early KG-RAG methods evaluated on open-domain knowledge graphs fail in dense enterprise settings because search expansion goes uncontrolled, and the study argues for industrial-specific adaptations.

**[9] SimGRAG: Leveraging Similar Subgraphs for Knowledge Graphs Driven Retrieval-Augmented Generation.** Improves retrieval precision by considering structural similarity — matching similar subgraphs rather than individual entities.

**[10] TagRAG: Tag-guided Hierarchical Knowledge Graph Retrieval-Augmented Generation.** A tag-guided hierarchical system that addresses the fragment-level retrieval limits of traditional approaches through hierarchical knowledge organisation.

**[11] Stepwise Contrastive Reasoning for Retrieval-Augmented Generation over Knowledge Graphs.** Presents a multi-stage reasoning process that iteratively refines understanding through contrastive analysis, improving the depth and completeness of retrieved information — while critiquing early KG-RAG's reliance on costly fine-tuning and offering a lightweight stepwise framework for navigating deep graph structures in multi-hop reasoning.

**[12] Think-on-Graph 2.0: Deep and Faithful Large Language Model Reasoning with Knowledge-guided Retrieval Augmented Generation.** Ensures both depth and faithfulness in LLM reasoning through structured guidance along knowledge-graph relationships, addressing limitations in the depth and completeness of retrieved information for complex reasoning tasks.

**[13] TruthfulRAG: Resolving Factual-level Conflicts in Retrieval-Augmented Generation with Knowledge Graphs.** Identifies a critical limitation of early RAG — the inability to resolve conflicts between retrieved external knowledge and an LLM's internal parametric knowledge — and resolves them with knowledge-graph-based verification. The reported evaluation measures a 34% reduction in hallucinations while maintaining response relevance.

**[14] TRIO: Task Refinement with Individual Optimization for Retrieval-Augmented Generation.** Addresses inadequate retrieval performance across diverse tasks through task refinement with individual optimization — task-specific strategy selection rather than one pipeline for every query.

**[15] mKG-RAG: Leveraging Multimodal Knowledge Graphs in Retrieval-Augmented Generation for Knowledge-intensive VQA.** Extends the chapter's argument to multimodal territory: it overcomes the reliance of early RAG-VQA on unstructured documents by integrating multimodal knowledge graphs that preserve structural relations, demonstrating significant improvements in answer accuracy on knowledge-intensive visual question answering.

**[16] Agentic Artificial Intelligence (AI): Architectures, Taxonomies, and Evaluation of Large Language Model Agents.** The taxonomy of agentic AI systems behind the chapter's closing thread, with detailed analysis of how control mechanisms interact with the intervention points of complex RAG architectures.

**[17] Domain-Specific Retrieval-Augmented Generation Using Vector Stores, Knowledge Graphs, and Tensor Factorization.** Tackles domain-specific hallucination by combining an ontology, vector stores, and tensor factorization. The comparative study provides empirical evidence that intervention-point selection correlates strongly with domain requirements, with the reported evaluation measuring a 25% retrieval-accuracy improvement in specialised domains over single-modality approaches.

**[18] mmRAG: A Modular Benchmark for Retrieval-Augmented Generation over Text, Tables, and Knowledge Graphs.** The benchmark that evaluates RAG systems across knowledge modalities and intervention points, providing standardised metrics for comparing architectural approaches.

**[19] Exploring Large Language Model-Based Intelligent Agents: Definitions, Methods, and Prospects.** A systematic review of intelligent-agent architectures, with particular attention to how intervention points in the pipeline affect system behaviour and performance.

**[20] Incentivizing Self-Learning in Large Language Models via Reinforcement Learning.** Explores problem-solving in unfamiliar domains that requires tightly coupled knowledge acquisition and reasoning — beyond simple factual retrieval.

**[21] Read Less, Solve More: Token-Efficient Sparse Reading of External Content for AI Agents.** Introduces SparseRead, which reduces token consumption by reading only the necessary evidence — making retrieval more cost-effective for certain applications.

**[22] CobbleAI: course-grounded adaptive learning with local LLM inference, retrieval-augmented generation and automatically constructed knowledge graphs.** A system built around budget constraints and data-residency requirements: local LLM inference with retrieval-augmented generation and automatically constructed knowledge graphs.

**[23] MemOnce: A Scalable Memory Architecture for Large Language Models.** Presents a memory architecture that maintains reusable memory states for future inference in long-horizon interactions.

**[24] A Survey of Agentic Reasoning for Large Language Models: Towards Recursively Self-Improving and Collective Agents.** Charts the paradigm shift toward treating LLMs as reasoning agents capable of recursively self-improving in open-ended environments.

**[25] PilotRL: Training Language Model Agents via Global Planning-Guided Progressive Reinforcement Learning.** Trains LLM agents via global planning-guided progressive reinforcement learning. Its trajectory argument — that optimal architectures may evolve over time, starting simple and incorporating more complex strategies — mirrors the chapter's own evolutionary arc.

**[26] Perceptual Generalization and Context in a Network Memory Inspired Long-Term Memory for Artificial Cognition.** The foundational long-term-memory work behind the chapter's discussion of context handling: memory structures that accommodate progressive acquisition of experience-based decision capabilities.

**[27] Modular RAG: Transforming RAG Systems into LEGO-like Reconfigurable Frameworks.** The compositional framing the chapter leans on when it describes reconfigurable pipelines: RAG systems as LEGO-like frameworks whose components can be recombined.

**[28] Respecting Temporal-Causal Consistency: Entity-Event Knowledge Graphs for Retrieval-Augmented Generation.** Maintains temporal consistency in RAG through entity-event knowledge graphs; the reported evaluation measures a 31% improvement on narrative documents with temporal structures.

**[29] Beyond the Leaderboard: A Synthesis of Tool-Use, Planning, and Reasoning Failures in Large Language Model Agents.** The failure-mode synthesis behind the newsroom thread: common failure patterns in multi-step planning and tool use, directly relevant to designing complex RAG pipelines for news applications.

**[30] Knowledge graph-extended retrieval augmented generation for question answering.** A training-free RAG-KG integration that pairs the LLM's natural-language interaction with the knowledge graph's coverage, overcoming both the LLM's knowledge gaps and the KG's interaction limits while remaining adaptable across different knowledge graphs.

**[31] Large Language Model Agents in Dynamic Mine Planning: Challenges, Opportunities, and Future Directions.** Outside the news domain but directly relevant to it: the challenges of implementing LLM agents in complex, dynamic environments, and of maintaining consistency across heterogeneous data sources — the same challenge news RAG pipelines face.

### Datasets and evaluation metrics

**Open-domain QA benchmarks.** The foundational generation was evaluated on the open-domain question-answering benchmarks of its era — the datasets behind Lewis's RAG, REALM, and FiD — and on knowledge-intensive tasks. Later studies added the still-standard trio of Natural Questions, TriviaQA, and HotpotQA, with performance measured by retrieval precision, recall, F1-score, and factuality accuracy (through human evaluation and automated verification systems).

**KG-RAG evaluation.** KG-RAG variants were additionally measured on multi-hop reasoning success, entity-linking accuracy, and the structural relevance of retrieved information, evaluated across both general and domain-specific QA to assess factual accuracy.

**Modality-spanning benchmarks.** The mmRAG benchmark covers text, tables, and knowledge graphs with standardised metrics for retrieval accuracy, generation quality, and latency. TruthfulRAG contributes factual-consistency benchmarks for KG-based interventions at different pipeline stages, while enterprise knowledge-graph repositories and multimodal VQA datasets complete the set for domain-specific and multimodal evaluation.

**Editorial metrics (newsroom thread).** The news production analysis used a journalistic factuality dataset of 10,000 verified claims, plus purpose-built measures: temporal consistency across story updates, source-attribution accuracy, retrieval relevance on a 1–10 scale, and an operational cost index comparing five-year total cost of ownership between custom and framework-based approaches.

**Spectrum decision metrics.** The retrieval-spectrum thread compared RAG, fine-tuning, long-context, and agentic retrieval on query complexity, token efficiency, knowledge-freshness requirements, source-tracing capability, and computational cost, to locate the transition thresholds between architectures.

**Implementation parameters.** Across the studies, the decisive parameters were the retriever (dense vector retrieval for kNN-LM; sparse or dense for open-domain QA), the external memory (parametric vs non-parametric; static document stores vs dynamic knowledge graphs), and the generator architecture (standard LLMs vs specialised multi-document fusion architectures such as FiD).

## Chapter 2 — Query Transformation — Fixing the Input

This chapter followed the first intervention point in the pipeline — the query itself — through four moves: hypothetical-document generation, knowledge-graph rewriting, step-back abstraction, and decomposition. This appendix preserves the research foundation beneath that narrative: an annotated guide to the sources this chapter introduced into the book's bibliography, keyed to the numbered entries in the References section, followed by the datasets, metrics, and implementation parameters the underlying studies used. Sources this chapter shares with Chapter 1 are annotated there.

### Annotated sources

**[32] Retrieval-Augmented Generation with Knowledge Graphs for Customer Service Question Answering.** The customer-service study that anchors the chapter's semantic-gap argument. It shows how structured representations improve retrieval over flat text in technical-support corpora — the canonical case of users who do not speak the document collection's terminology — and provides the evidence that generated documents act as translators between the user's register and the corpus's.

**[33] Document Knowledge Graph to Enhance Question Answering with Retrieval Augmented Generation.** The document-side complement to the query-side argument: organising the corpus itself into document knowledge graphs improves question answering by representing the semantic relationships between queries and technical documents more faithfully than flat stores — and its expansion behaviour is also the evidence for the specificity-dilution breaking point, where generation widens a narrow question past the documents that would have matched it.

**[34] From chat to act: large language model agents and agentic AI as the next frontier of AI in rheumatology.** The temporal-failure citation of the chapter: a domain where clinical guidance shifts on schedule, static model knowledge demonstrably cannot serve questions whose answers change, and the literature says so plainly. It is the standing warning that generated documents describe the world as it was at the training cutoff.

**[35] Large Language Model Agents for Biomedicine: A Comprehensive Review of Methods, Evaluations, Challenges, and Future Directions.** The biomedical agents review behind two breaking points: multi-step temporal reasoning (where embeddings lose the chronological structure that time-organised documents carry) and tool/external-data boundaries (where the model's internal representation does not contain the answer at all).

**[36] A Survey of Large Language Model Agents for Question Answering.** The survey that frames the agent-side context: capabilities and limitations of LLM agents in question answering, the meta-knowledge boundary (content yes, corpus statistics no), and the conversational-context failures that one-shot expansion cannot serve. It also supplies the ambiguity argument — generated documents commit to one interpretation of an ambiguous question.

**[37] FRAG: A Flexible Modular Framework for Retrieval-Augmented Generation based on Knowledge Graphs.** The framework cited across three of the chapter's moves — graph traversal in rewriting, precision gains with coverage caveats, and the diminishing-returns curve for step-back depth — FRAG's modular design is the working evidence that graph-based query transformation is a composable, tunable component rather than a monolithic commitment.

**[38] Enhancing Retrieval Augmented Generation Systems with Knowledge Graphs.** The knowledge-graph-quality citation: enrichment techniques for domain-specific graphs improve rewriting in well-curated fields, while sparsely formalised domains fail — including the quieter risk that a biased graph rewrites with the bias intact, the standing caveat on structure-dependent transformation.

**[39] ReCAP: Recursive Context-Aware Reasoning and Planning for Large Language Model Agents.** The context-drift citation: sequential retrieval dilutes the original goal through successive attempts, the drift persists regardless of model size (marking it structural, not a capacity problem), and recursive re-planning is the repair. The chapter's step-back section is built on this finding.

**[40] KA-RAG: Integrating Knowledge Graphs and Agentic Retrieval-Augmented Generation for an Intelligent Educational Question-Answering Model.** The educational deployment behind the hallucination-suppression claim: grounding retrieval in conceptual relationships and established pedagogical frameworks — with conceptual consistency checked before integration — measurably raises answer accuracy. Step-back as quality control, not just context widening.

**[41] KG-Anchored RAG: Retrieval-Augmented Generation for Power System Professional Documents Integrating Topic Modeling and Knowledge Graphs.** The power-systems study that calibrates step-back depth by domain specificity: documents mixing tight technical specification with broad operational principle profit from intermediate abstraction — terminology preserved, wider principles connected — rather than maximal generality.

**[42] Research on Graph-Retrieval Augmented Generation Based on Historical Text Knowledge Graphs.** The historical-text study making the same demand in the temporal dimension: navigating time-structured knowledge requires retrieval depth that respects the chronology the question implies — the chapter's evidence that abstraction level is not one parameter but several, one per structure of the material.

**[43] HybridRAG: Integrating Knowledge Graphs and Vector Retrieval Augmented Generation for Efficient Information Extraction.** The cost-discipline citation of the decomposition section: combining knowledge-graph and vector retrieval so each sub-query runs against the store it suits, executing only the sub-queries that promise value — the working template for the routing that keeps multi-query pipelines affordable.

**[44] Integrating Knowledge Graphs with Retrieval-Augmented Generation to Automate IoT Device Security Compliance.** The production pattern for decomposition outside the benchmark world: regulatory compliance decomposes long standards documents into checkable obligations and walks each against device evidence — monolithic retrieval fails not on accuracy but on tractability.

**[45] Dialogue Benchmark Generation from Knowledge Graphs with Cost-Effective Retrieval-Augmented LLMs.** The budget-decision citation: decomposition treated as an allocation problem, balancing retrieval spend against benchmark quality, with the cost-effectiveness frontier measured rather than assumed — the discipline the chapter argues every transformation pipeline needs.

### Datasets and evaluation metrics

**Alignment measures (query rewriting).** The instrument panel for any transformation this book covers: semantic-similarity scores between original and rewritten queries, entity-preservation rates (which key concepts survived the rewrite), and relationship-accuracy metrics (whether the connections between entities were kept) — alongside precision@k over the retrieved results and multi-hop retrieval accuracy for compound questions.

**Query-type taxonomies.** The embedding-alignment studies classified queries by type — temporal, conceptual, ambiguous, highly specific — and measured per type: retrieval precision, recall, and F1; embedding-distance measures between query, generated document, and corpus documents; and multi-step reasoning task success rates. The classification is the design tool: it is how a routing layer decides which transformation a query deserves.

**Domain-specific corpora.** The step-back line evaluated on power-system professional documents, historical-text knowledge graphs, multimodal knowledge graphs, and educational question–answer pairs — with latency and resource-consumption metrics counted alongside accuracy, because abstraction that cannot meet its latency budget is not deployed.

**Decomposition cost accounting.** The decomposition studies measured the cost-benefit ratio directly: sub-query count against corpus size, latency and resource utilisation per strategy, temporal-causal consistency of retrieved material, and post-retrieval processing load — the ledger that shows total cost falling on complex questions even as the retrieval line rises.

**Implementation parameters.** Across the studies the decisive parameters were the abstraction depth chosen per query (non-linear in complexity, diminishing past roughly two levels), the graph-coverage of the domain (which bounds rewriting quality), the routing threshold between direct, transformed, and decomposed retrieval, and the representation strategy hybrid — direct query embeddings for temporal and meta queries, generated documents for conceptual and terminology-gap queries, both fused where the query type is mixed.
