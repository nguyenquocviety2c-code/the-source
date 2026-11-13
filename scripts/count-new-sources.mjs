import { PrismaClient } from "@prisma/client"
const p = new PrismaClient()
try {
  const from = new Date("2026-11-11T22:30:00Z")
  const to = new Date("2026-11-11T22:40:00Z")
  const newSources = await p.Source.count({ where: { ingestedAt: { gte: from, lt: to } } })
  const before = await p.Source.count({ where: { ingestedAt: { lt: from } } })
  const total = await p.Source.count()
  console.log("NGUỒN MỚI hôm nay 05:30 VN:", newSources)
  console.log("Kho trước job:", before, "| sau job:", total)
  const newTitles = await p.Source.findMany({ where: { ingestedAt: { gte: from, lt: to } }, select: { title: true }, take: 5, orderBy: { ingestedAt: "desc" } })
  for (const t of newTitles) console.log("  •", (t.title || "").slice(0, 70))
} catch (e) { console.error("LỖI:", String(e?.message || e).slice(0, 500)) } finally { await p.$disconnect() }
