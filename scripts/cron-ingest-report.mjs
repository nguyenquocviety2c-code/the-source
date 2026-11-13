// cron-ingest-report.mjs — đọc kết quả job ingest gần nhất từ DB (chỉ dùng cho cron báo cáo)
import { PrismaClient } from "@prisma/client"

const p = new PrismaClient()
try {
  const j = await p.job.findFirst({
    where: { jobType: "ingest", createdAt: { gte: new Date("2026-11-11T22:00:00Z") } },
    orderBy: { createdAt: "desc" },
  })
  if (!j) { console.log("Không thấy job ingest hôm nay"); process.exit(0) }
  const n = JSON.parse(j.note || "{}")
  const qr = n.queryResults || []
  console.log("Job:", j.jobType, "| status:", j.status, "|", j.createdAt.toISOString().slice(11, 16), "UTC →", j.finishedAt?.toISOString().slice(11, 16), "UTC (= 05:30→05:35 VN)")
  console.log("Query chạy:", qr.length, "| fetched:", qr.reduce((s, q) => s + (q.fetched || 0), 0), "| NGUỒN MỚI:", qr.reduce((s, q) => s + (q.newSources || 0), 0))
  console.log("Revived:", n.revivedSteps, "| theo provider:", qr.map(q => `${q.provider}:+${q.newSources}`).join(", "))
  const zero = qr.filter(q => (q.newSources || 0) === 0)
  console.log("Query 0 nguồn mới:", zero.length)
  const totalSources = await p.source.count()
  console.log("Tổng kho nguồn hiện tại:", totalSources)
} catch (e) {
  console.error("LỖI:", String(e?.message || e).slice(0, 200))
} finally {
  await p.$disconnect()
}
