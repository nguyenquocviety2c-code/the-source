// CHẠY TAY PHA RESEARCH — TB duyệt 2 charter RAGS-00/01 ở Cổng 1 (15/11/2026),
// yêu cầu agent triển khai ngay thay vì đợi cron P3 06:30 hôm sau.
// Chạy nền: bun scripts/tmp/run-research.ts (log kèm stdout)
import { runPhase } from "../../src/lib/pipeline/phases"
import { db } from "../../src/lib/db"

console.log(`[run-research] khởi động ${new Date().toISOString()}`)
try {
  const r = await runPhase("research")
  console.log("[run-research] HOÀN TẤT", JSON.stringify(r, null, 1))
} catch (e) {
  console.error("[run-research] LỖI", (e as Error).message, (e as Error).stack)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
