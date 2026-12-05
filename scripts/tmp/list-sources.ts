// Liệt kê toàn bộ nguồn của 1 bài + tìm paper gốc trong kho nguồn toàn cục
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const aid = process.argv[3] ?? ""
const search = process.argv[4] ?? ""

async function main() {
  const links = await db.articleSource.findMany({
    where: { articleId: aid },
    include: { source: true },
    orderBy: { citationNo: "asc" },
  })
  console.log(`Nguồn của bài (${links.length}):`)
  for (const l of links) {
    console.log(`  [${String(l.citationNo).padStart(2)}] ${(l.claimText ?? "").slice(0, 60).replace(/\n/g, " ")}…`)
    console.log(`       → ${l.source.title.slice(0, 85)} | doi: ${l.source.doi ?? "(không)"}`)
  }
  if (search) {
    console.log(`\nTìm "${search}" trong kho nguồn toàn cục:`)
    const found = await db.source.findMany({
      where: { title: { contains: search, mode: "insensitive" } },
      select: { id: true, title: true, doi: true },
      take: 8,
    })
    for (const s of found) console.log(`  · ${s.title.slice(0, 85)} | doi: ${s.doi ?? "(không)"} | id: ${s.id.slice(0, 8)}`)
    if (!found.length) console.log("  (không có trong kho)")
  }
  await db.$disconnect()
}
main()
