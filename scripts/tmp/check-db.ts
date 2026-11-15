import { db } from "@/lib/db"
async function main() {
  const projects = await db.project.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { code: true, title: true, status: true, domain: true, productType: true, createdAt: true } })
  console.log("=== PROJECTS (10 mới nhất) ===")
  for (const p of projects) console.log(p.code, "|", p.status, "|", p.domain, "|", p.productType, "|", (p.title || "").slice(0, 55), "|", p.createdAt.toISOString().slice(0, 10))
  const arts = await db.article.findMany({ orderBy: { createdAt: "desc" }, take: 15, select: { title: true, status: true, lang: true, createdAt: true } })
  console.log("\n=== ARTICLES (15 mới nhất) ===")
  for (const a of arts) console.log(a.status.padEnd(14), a.lang, "|", a.title.slice(0, 60), "|", a.createdAt.toISOString().slice(0, 10))
  const counts = await db.article.groupBy({ by: ["status"], _count: true })
  console.log("\n=== ARTICLE STATUS COUNTS ===")
  for (const c of counts) console.log(c.status, c._count)
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
