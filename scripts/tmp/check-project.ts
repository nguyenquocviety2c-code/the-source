import { db } from "@/lib/db"
async function main() {
  const p = await db.project.findFirst({ where: { code: "CSS-2026-12" }, select: { code: true, researchQuestions: true, scopeIn: true, scopeOut: true, keywords: true, productType: true, seedSources: true, milestones: true, llmBudget: true, charterNote: true, settings: true, domain: true } })
  console.log(JSON.stringify(p, null, 1))
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
