import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
async function main() {
  const aid = "69326344-0556-4425-9f08-4815df9e5a62"
  const allGates = await db.gateDecision.findMany({
    where: { entityId: aid },
    orderBy: { createdAt: "asc" },
    select: { id: true, gate: true, decision: true, note: true, createdAt: true, decidedAt: true },
  })
  console.log("ALL GATE DECISIONS:", JSON.stringify(allGates, null, 1))
  const steps = await db.$queryRaw<{ name: string; status: string; idempotentKey: string; startedAt: Date; finishedAt: Date }[]>`
    SELECT name, status, "idempotentKey", "startedAt", "finishedAt" FROM "JobStep"
    WHERE "idempotentKey" ILIKE ${"%" + aid.slice(0, 8) + "%"}
       OR ("name" = ${"research:gate2_package"} AND "startedAt" > ${"2026-12-04T00:00:00Z"}::timestamptz)
    ORDER BY "startedAt" DESC LIMIT 40`
  console.log("JOB STEPS:", JSON.stringify(steps, null, 1))
  await db.$disconnect()
}
main()
