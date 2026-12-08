// Kiểm tra job đang chạy trước khi restart PM2
import { db } from "../../src/lib/db"

async function main() {
  const running = await db.job.findMany({ where: { status: { in: ["running", "pending", "queued"] } } })
  console.log(`Jobs đang chạy/đợi: ${running.length}`)
  for (const j of running.slice(0, 10)) {
    console.log(`  ${j.id.slice(0, 8)} | ${j.kind} | ${j.status} | update ${j.updatedAt?.toISOString?.() ?? "?"}`)
  }
  const gates = await db.gateDecision.findMany({ where: { decision: "pending" } })
  console.log(`GateDecision pending: ${gates.length}`)
  process.exit(0)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
