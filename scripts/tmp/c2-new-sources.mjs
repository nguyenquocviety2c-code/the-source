import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const dois = [
  "10.1145/3626772.3661370", // customer service QA
  "10.1016/j.ero.2025.06.012", // from chat to act
  "10.48550/arXiv.2503.19213", // agents QA survey
  "10.3390/info16100894", // biomedicine
  "10.48550/arXiv.2501.09957", // FRAG
  "10.48550/arXiv.2510.23822", // ReCAP
  "10.3390/electronics15112362", // KG-anchored
  "10.48550/arXiv.2506.15241", // historical
  "10.3390/app152312547", // KA-RAG
  "10.1145/3677052.3698671", // HybridRAG
  "10.1109/ISI65680.2025.11201135", // IoT
  "10.1145/3709681", // dialogue benchmark
  "10.1109/icecet61485.2024.10698122", // ICECET
]
const rows = await db.source.findMany({
  where: { doi: { in: dois } },
  select: { title: true, venue: true, pubDate: true, doi: true, trustScore: true, retracted: true },
})
for (const r of rows.sort((a,b)=>a.doi.localeCompare(b.doi))) console.log(JSON.stringify({ t: r.title, v: r.venue, y: r.pubDate?.getUTCFullYear(), doi: r.doi, trust: r.trustScore, retr: r.retracted }))
console.log("found:", rows.length, "of", dois.length)
await db.$disconnect()
