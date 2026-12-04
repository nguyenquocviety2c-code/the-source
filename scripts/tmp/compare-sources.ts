// So sánh nguồn trích: bài 134 (đã TB duyệt) vs bài mới 135/136 + xem collect_sources của job 135
import { db } from "../../src/lib/db"

console.log("═══ IDEA-134 Speculative RAG (chuẩn đã duyệt) ═══")
const a134 = await db.article.findFirst({
  where: { project: { code: "IDEA-2026-11-134" }, parentArticleId: null },
  select: { title: true, contentMd: true, sources: { include: { source: { select: { title: true, doi: true } } } } },
})
if (a134) {
  for (const s of a134.sources.sort((x, y) => x.citationNo - y.citationNo))
    console.log(`  [${s.citationNo}] ${s.source.title.slice(0, 85)} · ${s.source.doi ?? "-"}`)
  const md = a134.contentMd ?? ""
  console.log(`  bài có "If building" / "Nếu dựng" section: ${/If building|build guide|Khi dựng/i.test(md)}`)
  console.log(`  số từ: ${a134.contentMd?.split(/\s+/).length}`)
}

console.log("\n═══ collect_sources step của job 135 (Search-o1) ═══")
const p135 = await db.project.findUnique({ where: { code: "IDEA-2026-11-135" }, select: { id: true } })
const job135 = await db.job.findFirst({
  where: { jobType: "research", projectId: p135?.id },
  orderBy: { createdAt: "desc" },
  include: { steps: true },
})
for (const s of job135?.steps.sort((a, b) => a.stepNo - b.stepNo) ?? []) {
  if (s.name.includes("collect_sources") && s.output) {
    const out = JSON.stringify(s.output)
    console.log(out.slice(0, 3000))
  }
}
await db.$disconnect()
