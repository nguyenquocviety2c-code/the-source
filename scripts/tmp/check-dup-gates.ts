import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
async function main() {
  const dups = await db.$queryRaw<{ gate: number; "entityId": string; n: bigint }[]>`
    SELECT gate, "entityId", COUNT(*)::bigint as n
    FROM "GateDecision"
    WHERE decision = 'pending'
    GROUP BY gate, "entityId"
    HAVING COUNT(*) > 1
    ORDER BY gate, n DESC`
  console.log("DUP pending groups:", dups.length)
  for (const d of dups) console.log(JSON.stringify({ ...d, n: Number(d.n) }))
  const target = await db.gateDecision.findMany({
    where: { entityId: "69326344-0556-4425-9f08-4815df9e5a62" },
    orderBy: { createdAt: "asc" },
    select: { id: true, gate: true, decision: true, note: true, createdAt: true, decidedAt: true },
  })
  console.log("TARGET entity rows:", JSON.stringify(target, null, 1))
  const art = await db.article.findUnique({
    where: { id: "69326344-0556-4425-9f08-4815df9e5a62" },
    select: { id: true, title: true, status: true, lang: true, updatedAt: true },
  })
  console.log("ARTICLE:", JSON.stringify(art))
  await db.$disconnect()
}
main()
