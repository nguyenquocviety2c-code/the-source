// Dump đầy đủ nội dung + nguồn của 2 bài 135/136 để soát tay
import { db } from "../../src/lib/db"

for (const code of ["IDEA-2026-11-135", "IDEA-2026-11-136"]) {
  const a = await db.article.findFirst({
    where: { project: { code }, parentArticleId: null },
    select: { id: true, title: true, contentMd: true, sources: { include: { source: true } } },
  })
  if (!a) continue
  console.log(`\n########## ${code}: ${a.title} ##########`)
  console.log(`--- TOÀN BỘ NGUỒN (${a.sources.length}) ---`)
  for (const s of a.sources.sort((x, y) => x.citationNo - y.citationNo)) {
    console.log(`[${s.citationNo}] ${s.source.title} · doi:${s.source.doi ?? "-"} · ${s.source.venue ?? "-"} · ${s.source.pubDate?.getUTCFullYear() ?? "?"}`)
    if (s.claimText) console.log(`    claim: ${s.claimText.slice(0, 110)}`)
  }
  console.log(`--- THÂN BÀI (đế ${a.contentMd?.length ?? 0} ký tự) ---`)
  console.log(a.contentMd)
}
await db.$disconnect()
