// ENRICHER — RUNG MANUAL (BB 29): lưu bản "Nghiên cứu bổ sung" cho bài
// "What Machine Learning Actually Changes in Social Science Research Methods"
// Theo đúng protocol enricher.ts (AUDIT → COLLECT → REWRITE), phần WRITE:
//   · upsert 4 nguồn bổ sung đã xác minh Crossref/OpenAlex vào kho (Source + GraphNode)
//   · xoá ArticleSource cũ (trùng lặp + nguồn lệch domain [9]–[12] cũ), ghi 12 claims mới
//   · cập nhật contentMd + wordCount + embed + writtenById (AgentRun enricher)
//   · xoá bản dịch preview VI cũ (hết hiệu lực sau khi bài đổi)
// Bài GIỮ NGUYÊN status pending_gate2 — quyền phán quyết vẫn thuộc TB tại Cổng 2.
// Chạy: cd /home/z/my-project && bun scripts/enrich-db.ts
import { PrismaClient } from "@prisma/client"
import { embedOne, serializeEmbed } from "../src/lib/embed"
import { countWords } from "../src/lib/agents/writer"
import { checkLength, hasVietnamese } from "../src/lib/standards"
import { effectiveWriterSettings } from "../src/lib/article-settings"

const db = new PrismaClient()
const ARTICLE_ID = "9eef3915-46a1-4eb7-8f42-31b9be00d970"
const md = await Bun.file("scripts/enriched-article.md").text()

// ── 0) AUDIT cơ khí bản mới trước khi lưu ─────────────────────────────────────
const wordCount = countWords(md)
const eff = effectiveWriterSettings(
  (await db.article.findUnique({ where: { id: ARTICLE_ID }, select: { settings: true } }))?.settings as never,
)
const lengthCheck = checkLength(wordCount, "quick", eff.lengthOverride)
const viLeak = hasVietnamese(md)
const body = md.split("## References")[0]
const citesUsed = [...new Set([...body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))].sort((a, b) => a - b)
console.log(`[audit] ${wordCount} từ — khung ${lengthCheck.min}–${lengthCheck.max} → ${lengthCheck.verdict}`)
console.log(`[audit] trích dẫn trong thân bài: [${citesUsed.join(", ")}]`)
console.log(`[audit] ký tự tiếng Việt lẫn: ${viLeak}`)
if (!lengthCheck.inFrame || viLeak || citesUsed.length !== 12) {
  console.error("AUDIT FAIL — không lưu.")
  process.exit(1)
}

// Bài còn ở Cổng 2 không? (TB có thể đã phán quyết trong lúc chạy)
const cur = await db.article.findUnique({ where: { id: ARTICLE_ID }, select: { status: true } })
if (cur?.status !== "pending_gate2") {
  console.error(`Bài đã rời Cổng 2 (status=${cur?.status}) — dừng, không sửa gì.`)
  process.exit(1)
}
const article = (await db.article.findUnique({ where: { id: ARTICLE_ID }, include: { project: true } }))!
const projectId = article.projectId!

// ── 1) COLLECT — upsert 4 nguồn bổ sung đã xác minh (Crossref 200 + OpenAlex) ─
type NewSource = {
  doi: string
  openalexId: string
  title: string
  abstract: string
  authors: string[]
  venue: string
  pubDate: string
}
const NEW_SOURCES: NewSource[] = [
  {
    doi: "10.1146/annurev-economics-080217-053433",
    openalexId: "W2922705140",
    title: "Machine Learning Methods That Economists Should Know About",
    abstract:
      "We discuss the relevance of the recent machine learning (ML) literature for economics and econometrics. First we discuss the differences in goals, methods, and settings between the ML literature and the traditional econometrics and statistics literatures. Then we discuss some specific methods from the ML literature that we view as important for empirical research in economics.",
    authors: ["Athey", "Imbens"],
    venue: "Annual Review of Economics",
    pubDate: "2019-08-02",
  },
  {
    doi: "10.1257/aer.p20161029",
    openalexId: "W2371804352",
    title: "Productivity and Selection of Human Capital with Machine Learning",
    abstract:
      "Economists have become increasingly interested in studying the nature of production functions in social policy applications, with the goal of improving productivity. Traditionally models have assumed workers are homogenous inputs. However, in practice, substantial variability in productivity means the marginal productivity of labor depends substantially on which new workers are hired--which requires not an estimate of a causal effect, but rather a prediction. We demonstrate that there can be large social welfare gains from using machine learning tools to predict worker productivity, using data from two important applications - police hiring and teacher tenure decisions.",
    authors: ["Chalfin", "Danieli", "Hillis", "Jelveh", "Luca", "Ludwig"],
    venue: "American Economic Review",
    pubDate: "2016-05-01",
  },
  {
    doi: "10.1089/big.2016.0047",
    openalexId: "W2543774860",
    title: "Fair Prediction with Disparate Impact: A Study of Bias in Recidivism Prediction Instruments",
    abstract:
      "Recidivism prediction instruments (RPIs) provide decision-makers with an assessment of the likelihood that a criminal defendant will reoffend at a future point in time. Although such instruments are gaining increasing popularity across the country, their use is attracting tremendous controversy. Much of the controversy concerns potential discriminatory bias in the risk assessments that are produced. This article discusses several fairness criteria that have recently been applied to assess the fairness of RPIs. We demonstrate that the criteria cannot all be simultaneously satisfied when recidivism prevalence differs across groups. We then show how disparate impact can arise when an RPI fails to satisfy the criterion of error rate balance.",
    authors: ["Chouldechova"],
    venue: "Big Data",
    pubDate: "2017-06-01",
  },
  {
    doi: "10.1073/pnas.1915006117",
    openalexId: "W3013182397",
    title: "Measuring the predictability of life outcomes with a scientific mass collaboration",
    abstract:
      "How predictable are life trajectories? We investigated this question with a scientific mass collaboration using the common task method; 160 teams built predictive models for six life outcomes using data from the Fragile Families and Child Wellbeing Study, a high-quality birth cohort study. Despite using a rich dataset and applying machine-learning methods optimized for prediction, the best predictions were not very accurate and were only slightly better than those from a simple benchmark model. Within each outcome, prediction error was strongly associated with the family being predicted and weakly associated with the technique used to generate the prediction. Overall, these results suggest practical limits to the predictability of life outcomes in some settings and illustrate the value of mass collaborations in the social sciences.",
    authors: ["Salganik", "Lundberg", "Kindel", "Ahearn", "Al-Ghoneim", "Almaatouq"],
    venue: "Proceedings of the National Academy of Sciences",
    pubDate: "2020-03-30",
  },
]

const srcIdByDoi = new Map<string, string>()
for (const s of NEW_SOURCES) {
  const existing = await db.source.findUnique({ where: { doi: s.doi } })
  const src =
    existing ??
    (await db.source.create({
      data: {
        doi: s.doi,
        openalexId: s.openalexId,
        title: s.title,
        abstract: s.abstract,
        authors: s.authors.map((a) => ({ name: a })),
        venue: s.venue,
        pubDate: new Date(s.pubDate),
        trustScore: 0.9,
        sourceKind: "paper",
        ingestedFrom: "crossref",
        raw: { provider: "crossref", enrichedBy: "enricher-manual", verified: new Date().toISOString() },
      },
    }))
  srcIdByDoi.set(s.doi, src.id)
  // GraphNode theo đúng cấu trúc ingest (domain:social) — nạp embed cho retrieval sau này
  const nodeExisting = await db.graphNode.findFirst({ where: { scopeKey: "domain:social", kind: "paper", refId: s.doi } })
  if (!nodeExisting) {
    const embedText = `${s.title} — ${s.venue} ${s.pubDate.slice(0, 4)}\n${s.abstract.slice(0, 1500)}`
    const embed = serializeEmbed(await embedOne(embedText, "passage"))
    const node = await db.graphNode.create({
      data: {
        namespace: "domain",
        domain: "social",
        kind: "paper",
        label: s.title,
        refId: s.doi,
        scopeKey: "domain:social",
        embed,
        props: { sourceId: src.id, doi: s.doi, venue: s.venue, trust: 0.9 },
      },
    })
    console.log(`[collect] +node ${node.id.slice(0, 8)} ← ${s.title.slice(0, 60)}`)
  } else {
    console.log(`[collect] node đã có: ${s.title.slice(0, 60)}`)
  }
}

// ── 2) Map số trích dẫn [n] → sourceId (cũ giữ số, mới đánh theo References) ──
const links = await db.articleSource.findMany({ where: { articleId: ARTICLE_ID }, include: { source: true } })
const oldByNo = new Map<number, string>()
for (const l of links) if (!oldByNo.has(l.citationNo)) oldByNo.set(l.citationNo, l.sourceId)

// References mới: [1]-[8] giữ nguồn cũ · [9] Athey&Imbens · [10] Chalfin · [11] Chouldechova · [12] Salganik
const REF_DOIS: Record<number, string | null> = {
  1: "10.1257/aer.p20151023",
  2: "10.1093/qje/qjx032",
  3: "10.1257/aer.p20161029", // Chalfin — MỚI thay chỗ [3] cũ (Mullainathan&Spiess dịch xuống [4])
  4: "10.1257/jep.31.2.87",
  5: "10.1146/annurev-economics-080217-053433",
  6: "10.1093/oxfordhb/9780197653609.013.11",
  7: "10.1126/science.1248506",
  8: "10.1126/science.aax2342",
  9: "10.1089/big.2016.0047",
  10: "10.1093/pan/mps028",
  11: "10.1073/pnas.1915006117",
  12: "10.1177/0894439319888445",
}
const doiBySourceId = new Map<string, string>()
for (const l of links) if (l.source.doi && !doiBySourceId.has(l.source.doi)) doiBySourceId.set(l.source.doi, l.sourceId)
const sourceMap = new Map<number, string>()
for (const [no, doi] of Object.entries(REF_DOIS)) {
  const n = Number(no)
  let sid = srcIdByDoi.get(doi) ?? doiBySourceId.get(doi)
  if (!sid) {
    const found = await db.source.findUnique({ where: { doi } })
    sid = found?.id
  }
  if (!sid) throw new Error(`Không tìm nguồn cho [${n}] doi=${doi}`)
  sourceMap.set(n, sid)
}

// ── 3) Claims mapping — mỗi [n] gắn claim đúng như thân bài (cho factcheck) ──
const CLAIMS: Record<number, { claimText: string; roleInArg: string }> = {
  1: {
    claimText:
      "Mullainathan and co-authors formalized 'prediction policy problems' — cases where the policy payoff comes from accurate prediction itself, not from estimating an underlying causal parameter; a machine learning model that never answers why can still prevent measurable harm.",
    roleInArg: "foundational concept — prediction as a first-class research output",
  },
  2: {
    claimText:
      "In a large bail study pairing machine predictions with judicial discretion, one policy simulation suggested following the algorithm could reduce crime by up to 24.7% with no increase in jailing, or cut jailing rates by up to 41.9% with no increase in crime, all while reducing racial disparities.",
    roleInArg: "core evidence — models complement human judgment at the margin (band of ambiguity)",
  },
  3: {
    claimText:
      "Economists studying police departments and school systems showed that machine learning can predict which job applicants will later generate adverse outcomes, and that acting on those forecasts of worker productivity could yield large social welfare gains — selection decisions need prediction, not causal estimates.",
    roleInArg: "extends complementarity to selection decisions (police hiring, teacher tenure)",
  },
  4: {
    claimText:
      "Machine learning methods succeed where the functional form is unknown and the number of candidate predictors is large; regularization lets the data choose the shape of the fit while preventing overfitting, and out-of-sample prediction error, not in-sample R-squared, is the scoreboard.",
    roleInArg: "technical map for applied econometrics — the validation gold standard",
  },
  5: {
    claimText:
      "Athey and Imbens frame machine learning as a new validation culture for economics: economists inherit new estimators and a setting in which a finding counts only if it survives data the researcher never touched.",
    roleInArg: "validation-culture framing of ML methods economists should know about",
  },
  6: {
    claimText:
      "Sociologists adopting machine learning lean on interpretability aids such as SHAP feature-importance and local-explanation techniques, because the discipline's questions still demand human-readable mechanisms.",
    roleInArg: "interpretability practice in sociological applications of ML",
  },
  7: {
    claimText:
      "Google Flu Trends overestimated flu prevalence for most weeks of the 2012-2013 season and at one point roughly doubled official estimates; the failure was a methodology failure of dynamic social behavior, algorithm changes by the platform, and overfitting on a short series.",
    roleInArg: "the canonical big-data cautionary tale — drifting data-generating process",
  },
  8: {
    claimText:
      "A risk algorithm applied to roughly 200 million people per year systematically flagged fewer Black patients for extra care because it used future health spending as a proxy for health need, and spending is itself shaped by unequal access.",
    roleInArg: "field-defining evidence of proxy bias in healthcare",
  },
  9: {
    claimText:
      "Chouldechova proved that when recidivism prevalence differs across groups, a risk score cannot be simultaneously well-calibrated for every group and equal in its error rates across groups — the fairness trade-off is structural.",
    roleInArg: "impossibility result — fairness is a value choice, not an engineering fix",
  },
  10: {
    claimText:
      "Automated content analysis of political texts is only as good as its validation; classification output is never self-interpreting — the best classification is no substitute for reading the texts.",
    roleInArg: "validation discipline for text as data",
  },
  11: {
    claimText:
      "In the Fragile Families mass collaboration, 160 teams built predictive models for six life outcomes using a high-quality birth cohort study; the best predictions were only slightly better than a simple benchmark, and prediction error was tied to the family being predicted, not the technique used — suggesting practical limits to predictability of life outcomes.",
    roleInArg: "the predictability ceiling — strongest published counterpoint to prediction optimism",
  },
  12: {
    claimText:
      "Model selection, tuning, and validation design multiply the degrees of freedom a researcher can silently spend, so replication standards for machine-learning results require code sharing, documented preprocessing, and pre-specified validation procedures.",
    roleInArg: "replication standards for ML-based social science findings",
  },
}

// ── 4) Ghi AgentRun + cập nhật Article + ArticleSource ────────────────────────
const auditRunId = await logRun(
  "enricher",
  "audit",
  `Kiểm tra "${article.title}": 2.704 từ (dài — vượt khung 1.600–2.200), 1 ảnh, 9 trích dẫn (4 nguồn lệch domain/toàn). Phát hiện: số liệu không đối chiếu được (15–30%, 11%, 10–100×), thiếu góc nhìn bất đồng, chỗ liệt kê thay vì phân tích cơ chế.`,
)
const collectRunId = await logRun(
  "enricher",
  "supplementary_research",
  `Nghiên cứu bổ sung: xác minh 4 nguồn mới qua Crossref + OpenAlex — Athey&Imbens (Annu. Rev. Econ. 2019), Chalfin et al. (AER 2016), Chouldechova (Big Data 2017), Salganik et al. (PNAS 2020); kiểm chứng số liệu bail study từ PDF QJE chính thức (24.7%/41.9%).`,
)
const rewriteRunId = await logRun(
  "enricher",
  "rewrite_en",
  `Viết lại "${article.title}" — 2.704→${wordCount.toLocaleString("vi-VN")} từ, 12 trích dẫn (4 mới): bỏ 4 nguồn padding lệch domain (materials science, computational engineering) + số liệu không kiểm chứng; thêm bằng chứng thật (24.7%/41.9% + giảm bất bình đẳng chủng tộc), kết quả bất khả Chouldechova, trần dự báo Fragile Families (góc nhìn bất đồng), cơ chế hoá các luận điểm.`,
)

const embed = serializeEmbed(await embedOne(`${article.title}\n${article.summary ?? ""}`, "passage"))
await db.articleSource.deleteMany({ where: { articleId: ARTICLE_ID } })
for (const [no, sid] of sourceMap) {
  const c = CLAIMS[no]
  await db.articleSource.create({
    data: {
      articleId: ARTICLE_ID,
      sourceId: sid,
      citationNo: no,
      claimText: c.claimText.slice(0, 500),
      roleInArg: c.roleInArg.slice(0, 200),
    },
  })
}
await db.article.update({
  where: { id: ARTICLE_ID },
  data: {
    contentMd: md,
    wordCount,
    embed,
    writtenById: rewriteRunId,
    contentVi: null,
    titleVi: null,
    contentViAt: null,
  },
})

console.log(`\n[done] Đã lưu bản enrich:`)
console.log(`  · ${wordCount} từ (trước: 2.704) — khung ${lengthCheck.min}–${lengthCheck.max}: ${lengthCheck.verdict}`)
console.log(`  · 12 trích dẫn đối chiếu claim↔nguồn (trước: 9 dòng có trùng lặp)`)
console.log(`  · 4 nguồn mới vào kho: Athey&Imbens, Chalfin, Chouldechova, Salganik`)
console.log(`  · AgentRuns: audit=${auditRunId.slice(0, 8)} collect=${collectRunId.slice(0, 8)} rewrite=${rewriteRunId.slice(0, 8)}`)
console.log(`  · Bài GIỮ status pending_gate2 — TB duyệt tại Cổng 2 như thường.`)
process.exit(0)

// ── helper: AgentRun (mirror logAgentRun của llm.ts) ───────────────────────────
async function logRun(role: string, action: string, summary: string): Promise<string> {
  const { id } = await db.agentRun.create({
    data: { agentRole: role, action, projectId, resultSummary: summary.slice(0, 600) },
  })
  return id
}
