// KIỂM ĐỊNH SAU 3 CHARTER — điểm, từ, cover, VI, cảnh báo factcheck
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  for (const code of ["IDEA-2026-11-75", "IDEA-2026-12-15", "IDEA-2026-12-16"]) {
    const p = await db.project.findUnique({ where: { code }, include: { chapter: true } })
    if (!p) continue
    const arts = await db.article.findMany({
      where: { projectId: p.id },
      include: { reviews: true, sources: true },
    })
    console.log(`\n### ${code} — ch${p.chapter?.order} · project ${p.status}`)
    for (const a of arts) {
      const best = a.reviews.length ? Math.max(...a.reviews.map((r) => r.total)) : null
      const vi = a.parentArticleId ? `VI của ${a.parentArticleId.slice(0, 8)}` : "bản gốc EN"
      console.log(
        `  [${a.lang}] ${a.status} · ${a.wordCount ?? "?"} từ · điểm ${best ?? "?"} · cover: ${a.coverImage ? "CÓ" : "KHÔNG"} · ${vi}`,
      )
      console.log(`    title: ${a.title.slice(0, 85)}`)
      if (a.lang === "vi" && !a.contentVi) console.log(`    ⚠ VI thiếu contentVi!`)
      if (a.lang === "en" && !a.contentVi) console.log(`    (bản EN chưa có bản dịch song song — bình thường, VI là dòng riêng)`)
      const warns = (a.appendix as { factcheck?: { warnings?: unknown[] } } | null)?.factcheck?.warnings ?? []
      if (warns.length) console.log(`    ⚠ cảnh báo factcheck: ${warns.length}`)
      console.log(`    trích nguồn: ${a.sources.length}`)
    }
  }
}

main().finally(() => db.$disconnect())
