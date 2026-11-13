// ENRICHER — hoàn tất nạp node cho 4 nguồn bổ sung: stub node được gán embed + sourceId
import { PrismaClient } from "@prisma/client"
import { embedOne, serializeEmbed } from "../src/lib/embed"
const db = new PrismaClient()
const ITEMS = [
  { doi: "10.1146/annurev-economics-080217-053433", title: "Machine Learning Methods That Economists Should Know About", venue: "Annual Review of Economics", year: "2019",
    abstract: "We discuss the relevance of the recent machine learning (ML) literature for economics and econometrics. First we discuss the differences in goals, methods, and settings between the ML literature and the traditional econometrics and statistics literatures. Then we discuss some specific methods from the ML literature that we view as important for empirical research in economics." },
  { doi: "10.1257/aer.p20161029", title: "Productivity and Selection of Human Capital with Machine Learning", venue: "American Economic Review", year: "2016",
    abstract: "Economists have become increasingly interested in studying the nature of production functions in social policy applications, with the goal of improving productivity. Traditionally models have assumed workers are homogenous inputs. However, in practice, substantial variability in productivity means the marginal productivity of labor depends substantially on which new workers are hired--which requires not an estimate of a causal effect, but rather a prediction. We demonstrate that there can be large social welfare gains from using machine learning tools to predict worker productivity, using data from two important applications - police hiring and teacher tenure decisions." },
  { doi: "10.1089/big.2016.0047", title: "Fair Prediction with Disparate Impact: A Study of Bias in Recidivism Prediction Instruments", venue: "Big Data", year: "2017",
    abstract: "Recidivism prediction instruments (RPIs) provide decision-makers with an assessment of the likelihood that a criminal defendant will reoffend at a future point in time. Much of the controversy concerns potential discriminatory bias in the risk assessments that are produced. We demonstrate that several fairness criteria cannot all be simultaneously satisfied when recidivism prevalence differs across groups, and show how disparate impact can arise when an RPI fails to satisfy error rate balance." },
  { doi: "10.1073/pnas.1915006117", title: "Measuring the predictability of life outcomes with a scientific mass collaboration", venue: "Proceedings of the National Academy of Sciences", year: "2020",
    abstract: "How predictable are life trajectories? 160 teams built predictive models for six life outcomes using data from the Fragile Families and Child Wellbeing Study, a high-quality birth cohort study. Despite using a rich dataset and applying machine-learning methods optimized for prediction, the best predictions were not very accurate and were only slightly better than those from a simple benchmark model. Overall, these results suggest practical limits to the predictability of life outcomes in some settings." },
]
for (const it of ITEMS) {
  const src = await db.source.findUnique({ where: { doi: it.doi } })
  if (!src) throw new Error("missing source " + it.doi)
  const node = await db.graphNode.findFirst({ where: { scopeKey: "domain:social", kind: "paper", refId: it.doi } })
  if (!node) throw new Error("missing node " + it.doi)
  const embed = node.embed ?? serializeEmbed(await embedOne(`${it.title} — ${it.venue} ${it.year}\n${it.abstract.slice(0, 1500)}`, "passage"))
  const props = { ...((node.props as Record<string, unknown>) ?? {}), sourceId: src.id, doi: it.doi, venue: it.venue, trust: 0.9 }
  await db.graphNode.update({ where: { id: node.id }, data: { embed, props } })
  console.log(`[fix] ${it.doi} → node ${node.id.slice(0, 8)} embed=${embed ? "ok" : "?"} sourceId=${src.id.slice(0, 8)}`)
}
process.exit(0)
