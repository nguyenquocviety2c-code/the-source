// FIX 05/12 — dọn hàng pending TRÙNG entity (root cause duplicate-key QueueScreen):
// với mỗi (gate, entityId) có >1 hàng decision=pending → giữ hàng MỚI NHẤT,
// XOÁ các hàng cũ (đều là artefact đóng gói lặp của pipeline, chưa từng có
// phán quyết TB — không mất dữ liệu phán quyết thật).
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
async function main() {
  const pendings = await db.gateDecision.findMany({
    where: { decision: "pending" },
    orderBy: { createdAt: "asc" },
    select: { id: true, gate: true, entityId: true, note: true, createdAt: true },
  })
  const latest = new Map<string, (typeof pendings)[number]>()
  for (const d of pendings) latest.set(`${d.gate}:${d.entityId}`, d)
  const stale = pendings.filter((d) => latest.get(`${d.gate}:${d.entityId}`)!.id !== d.id)
  console.log("pending rows:", pendings.length, "· stale dupes to delete:", stale.length)
  for (const s of stale) {
    console.log("DELETE", JSON.stringify({ gate: s.gate, entityId: s.entityId, id: s.id, note: s.note, createdAt: s.createdAt }))
    await db.gateDecision.delete({ where: { id: s.id } })
  }
  const after = await db.$queryRaw<{ gate: number; n: bigint }[]>`
    SELECT gate, COUNT(*)::bigint n FROM "GateDecision" WHERE decision = 'pending' GROUP BY gate ORDER BY gate`
  console.log("AFTER per-gate pending:", JSON.stringify(after.map((r) => ({ gate: r.gate, n: Number(r.n) }))))
  await db.$disconnect()
}
main()
