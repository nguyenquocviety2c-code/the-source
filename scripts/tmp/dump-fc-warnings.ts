// Xem chi tiết các cảnh báo kiểm định cơ khí của 4 bài — đọc JobStep output lần factcheck gần nhất
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const IDS = [
  "2c7dbc00-7b7a-4170-83bc-548b40e2858a", // Proposition-Level Retrieval
  "69326344-0556-4425-9f08-4815df9e5a62", // Semantic Caching
  "0f33c023-6905-421f-ad76-0c95da2db338", // Custom RAG Pipelines
  "1c0de9d6-6fa1-4580-9721-880d267730d5", // SiReRAG
]

async function main() {
  for (const aid of IDS) {
    const a = await db.article.findUnique({ where: { id: aid }, select: { title: true, slug: true } })
    console.log("\n##########", a?.title.slice(0, 70))
    // các jobStep gần nhất có tên chứa factcheck cho bài này — qua job của project của bài
    const art = await db.article.findUnique({ where: { id: aid }, select: { projectId: true } })
    const jobs = await db.job.findMany({
      where: { projectId: art?.projectId ?? "" },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, jobType: true, createdAt: true },
    })
    let found = false
    for (const j of jobs) {
      const steps = await db.jobStep.findMany({
        where: { jobId: j.id, name: { contains: "factcheck" } },
        orderBy: { stepNo: "desc" },
      })
      for (const s of steps) {
        const out = s.output as Record<string, unknown> | null
        const checks = (out as { checks?: Array<Record<string, unknown>> } | null)?.checks
        if (!Array.isArray(checks)) continue
        found = true
        console.log(`  [job ${j.id.slice(0, 8)} @ ${j.createdAt.toISOString().slice(5, 16)}] bước ${s.name} (${s.status}):`)
        for (const c of checks) {
          const st = String(c.status)
          const mark = st === "pass" ? "✓" : st === "warn" ? "⚠️" : "✗"
          console.log(`    ${mark} [${c.citationNo}] ${st.toUpperCase()}${c.note ? " — " + c.note : ""} · doi=${String(c.doi ?? "(không)")}`)
          if (st !== "pass") console.log(`       nguồn: ${String(c.sourceTitle).slice(0, 80)}`)
        }
        break // chỉ bước factcheck mới nhất của job mới nhất
      }
      if (found) break
    }
    if (!found) {
      // fallback: tóm tắt trong settings
      const a2 = await db.article.findUnique({ where: { id: aid }, select: { settings: true } })
      const fc = (a2?.settings as Record<string, unknown> | null)?.factcheck
      console.log("  (không tìm thấy JobStep chi tiết — tóm tắt settings):", JSON.stringify(fc))
    }
  }
  await db.$disconnect()
}
main()
