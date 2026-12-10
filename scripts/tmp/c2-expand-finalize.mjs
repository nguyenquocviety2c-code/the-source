// C2 EXPAND — finalize: body v2 + references [46]-[54] + appendix annotations
// Runs from project root with DATABASE_URL sourced.
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';

const BOOK = 'a80a893f-bb71-49fa-8343-dc973a5d2a35';
const CH2 = 'a558759c-d86b-44e0-88d2-3e1d21184537';
const db = new PrismaClient();

// ─── 1) BODY ───────────────────────────────────────────────────────────────
const bodyMd = readFileSync('scripts/tmp/ch2-body-v2.md', 'utf8').trim() + '\n';

// ─── 2) NEW REFERENCES [46]-[54] ─────────────────────────────────────────────
const newRefs = [
'[46] Memory poisoning attacks on retrieval-augmented Large Language Model agents via deceptive semantic reasoning — Engineering Applications of Artificial Intelligence (2026). DOI: 10.1016/j.engappai.2026.113968.',
'[47] Large Language Model Based Multi-agents: A Survey of Progress and Challenges — International Joint Conference on Artificial Intelligence (2024). DOI: 10.24963/ijcai.2024/890.',
'[48] SteerDistill: Quantizing LLM Agents via Closed-Loop Teacher Steering — Hugging Face Papers (2026).',
'[49] PseudoAct: Leveraging Pseudocode Synthesis for Flexible Planning and Action Control in Large Language Model Agents — arXiv (2026). DOI: 10.48550/arXiv.2602.23668.',
'[50] Can Large Language Models Transform Computational Social Science? — Computational Linguistics (2023). DOI: 10.1162/coli_a_00502.',
'[51] Personal Large Language Model Agents: A Case Study on Tailored Travel Planning — Conference on Empirical Methods in Natural Language Processing (2024). DOI: 10.18653/v1/2024.emnlp-industry.37.',
'[52] The Surprising Effectiveness of Deleting Weights in LLM Post-Training — Hugging Face Papers (2026).',
'[53] LCM-Promo: An LLM-Based Uplift Model for Promotion Allocation — Hugging Face Papers (2026).',
'[54] Explicit Style Extraction for Personalized Long-Form Text Generation — Hugging Face Papers (2026).',
];

// ─── 3) NEW APPENDIX ANNOTATIONS ─────────────────────────────────────────────
const newAnnotations = `**[46] Memory poisoning attacks on retrieval-augmented Large Language Model agents via deceptive semantic reasoning.** The security citation behind the chapter's plausibility warning: retrieval-augmented agents are vulnerable to deceptive semantic reasoning that poisons the very store they trust — the reason a generated document must be treated as a probe, never as evidence.

**[47] Large Language Model Based Multi-agents: A Survey of Progress and Challenges.** The multi-agent survey behind the frontier's representation proposal: specialised agents handling different aspects of a complex query — temporal reasoning, conceptual relationships, domain-specific knowledge — with their contributions combined into a composite representation no single expansion could produce.

**[48] SteerDistill: Quantizing LLM Agents via Closed-Loop Teacher Steering.** Cited for the long-horizon boundary: task requirements and environmental conditions evolve, and static document embeddings cannot represent information needs that change through interaction.

**[49] PseudoAct: Leveraging Pseudocode Synthesis for Flexible Planning and Action Control in Large Language Model Agents.** The long-horizon planning and action-control citation behind the multi-step reasoning breaking point — why complex reasoning queries oversimplify in generation and lose the nuance specialist documents match on.

**[50] Can Large Language Models Transform Computational Social Science?** Cited for how large models handle semantic representation of complex concepts — context for embedding techniques that could preserve query-specific nuances without full document expansion.

**[51] Personal Large Language Model Agents: A Case Study on Tailored Travel Planning.** The case study behind the personalisation breaking point: context-specific, user-dependent information that generic document generation cannot represent — the generated text describes the topic, not the person asking.

**[52] The Surprising Effectiveness of Deleting Weights in LLM Post-Training.** Post-training research cited alongside [50]: understanding how knowledge is represented in model weights may inform embedding strategies that better preserve the semantic essence of compressed queries.

**[53] LCM-Promo: An LLM-Based Uplift Model for Promotion Allocation.** The domain-specific fine-tuning citation for user-targeted retrieval: specialised models improving semantic representation for particular domains — the promotion-targeting case for queries that depend on who is asking.

**[54] Explicit Style Extraction for Personalized Long-Form Text Generation.** The style-preservation citation for step-back: extracting and holding the user's stylistic voice so abstraction does not buy accuracy at the price of tone.

`;

const newDatasetsPara = `**Proximity and behavioural measures (embedding-alignment studies).** The embedding-alignment line measured semantic proximity directly — cosine similarity and Euclidean distance between query, generated document, and corpus documents — alongside document-embedding quality metrics (coherence, specificity, coverage), retrieval precision, recall, and F1, and multi-step reasoning success rates, with queries classified by type (temporal, conceptual, ambiguous, specific) so per-type results could be compared. The rewriting line added behavioural evidence: A/B tests across thousands of real queries, measured on click-through rate and answer relevance, plus knowledge-graph coverage metrics (the proportion of domain entities and relationships the graph actually represents), entity-preservation scores, relationship-accuracy metrics, and precision@K — with purpose-built query-alignment benchmarks pairing original queries with their ideal rewrites, and temporal-causal and multimodal query datasets for the structures this chapter keeps insisting on.`;

// ─── MAIN ──────────────────────────────────────────────────────────────────
async function main() {
  // body sanity
  const bodyWords = bodyMd.trim().split(/\s+/).length;
  if (bodyWords < 5000) throw new Error(`body too short: ${bodyWords}`);
  const cites = new Set();
  for (const m of bodyMd.matchAll(/\[([0-9][0-9, ]*[0-9])\]/g)) m[1].split(',').forEach((x) => cites.add(parseInt(x.trim(), 10)));
  const missing = [46,47,48,49,50,51,52,53,54].filter((n) => !cites.has(n));
  if (missing.length) throw new Error(`new refs not cited in body: ${missing}`);
  if (/\{\{/.test(bodyMd)) throw new Error('leftover {{ }} citation markers in body');
  const heads = [...bodyMd.matchAll(/^##\s+2\.(\d)\s+/gm)].map((m) => m[1]);
  if (heads.join('') !== '123456789') throw new Error(`heading sequence broken: ${heads}`);

  await db.bookSection.upsert({
    where: { bookId_key: { bookId: BOOK, key: `body:${CH2}` } },
    create: { bookId: BOOK, key: `body:${CH2}`, contentMd: bodyMd },
    update: { contentMd: bodyMd },
  });
  console.log('✓ body:upserted words=' + bodyWords);

  // references: append [46]-[54] inside the Chapter 2 block (last block)
  const refsSec = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'references' } } });
  let refs = refsSec.contentMd;
  const curMax = Math.max(...[...refs.matchAll(/^\[(\d+)\]/gm)].map((m) => parseInt(m[1], 10)));
  if (curMax !== 45) throw new Error(`expected references up to [45], found max ${curMax}`);
  if (refs.includes('[46]')) throw new Error('references already contain [46] — re-run guard');
  refs = refs.trimEnd() + '\n\n' + newRefs.join('\n\n') + '\n';
  await db.bookSection.update({ where: { id: refsSec.id }, data: { contentMd: refs } });
  console.log('✓ references: appended [46]–[54]');

  // appendix: insert annotations before ch2's "### Datasets..." + new datasets para at end
  const appxSec = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: 'appendix' } } });
  let appx = appxSec.contentMd;
  if (appx.includes('**[46] Memory poisoning')) throw new Error('appendix already annotated [46] — re-run guard');
  const ch2Idx = appx.indexOf('## Chapter 2 — Query Transformation');
  if (ch2Idx < 0) throw new Error('ch2 appendix block not found');
  const dsIdx = appx.indexOf('### Datasets and evaluation metrics', ch2Idx);
  if (dsIdx < 0) throw new Error('ch2 datasets heading not found');
  appx = appx.slice(0, dsIdx) + newAnnotations + '\n' + appx.slice(dsIdx);
  appx = appx.trimEnd() + '\n\n' + newDatasetsPara + '\n';
  await db.bookSection.update({ where: { id: appxSec.id }, data: { contentMd: appx } });
  console.log('✓ appendix: +9 annotations +1 datasets paragraph');

  await db.$disconnect();
}
main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
