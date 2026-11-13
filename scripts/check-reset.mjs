import { PrismaClient } from "@prisma/client"
const p = new PrismaClient()
try {
  const sources = await p.Source.count()
  const nodes = await p.GraphNode.count()
  const edges = await p.GraphEdge.count()
  const jobs = await p.Job.findMany({ orderBy: { createdAt: "desc" }, take: 3 })
  console.log("DB: sources =", sources, "| graph nodes =", nodes, "| edges =", edges)
  for (const j of jobs) console.log("Job gần nhất:", j.jobType, "|", j.status, "|", j.createdAt.toISOString().slice(0, 16))
} catch (e) { console.error("LỖI DB:", String(e?.message || e).slice(0, 150)) } finally { await p.$disconnect() }
