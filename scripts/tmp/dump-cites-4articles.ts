// Dump toàn bộ trích dẫn (citationNo → nguồn + claim) của 4 bài + tìm nguồn thay thế trong kho
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const IDS = [
  ["1ca2e6fa-90b8-4a76-9e98-d114275fab1a", "17"],
  ["0e52acd8-8c9c-43de-92dd-d972a97db8da", "16"],
  ["34862933-5425-47e4-a231-34703c784f0d", "15"],
  ["7346a033-f514-43bb-87b6-4da52336445f", "RAGS-11"],
]

async function main() {
  for (const [aid, tag] of IDS) {
    const links = await db.articleSource.findMany({
      where: { articleId: aid },
      include: { source: true },
      orderBy: { citationNo: "asc" },
    })
    console.log(`\n━━━ ${tag} — ${links.length} trích dẫn`)
    for (const l of links) {
      console.log(`  [${l.citationNo}] ${l.source.title.slice(0, 80)}`)
      console.log(`      claim: ${(l.claimText ?? "").slice(0, 150)}`)
    }
  }
  // tìm nguồn theo từ khoá cho 4 claim
  console.log("\n═══ TÌM NGUỒN TRONG KHO ═══")
  const searches: [string, string][] = [
    ["17 cần PoisonedRAG", "poison"],
    ["16 cần chi phí chú thích/đánh giá", "annotat"],
    ["15 cần drift/monitoring", "drift"],
    ["RAGS-11 cần chunk/document retrieval", "chunk"],
  ]
  for (const [label, kw] of searches) {
    const found = await db.source.findMany({
      where: { title: { contains: kw, mode: "insensitive" } } as never,
      take: 8,
      select: { title: true, doi: true, arxivId: true, sourceKind: true },
    })
    console.log(`\n— ${label} (kw '${kw}'): ${found.length}`)
    for (const s of found) console.log(`    · ${s.title.slice(0, 90)} ${s.arxivId ? "(" + s.arxivId + ")" : s.doi ? "(" + s.doi + ")" : ""}`)
  }
}
main().finally(() => db.$disconnect())
