// XỬ LÝ CẢNH BÁO KIỂM ĐỊNH CƠ KHÍ — điều phối enrich tuần tự cho các bài bị cảnh báo
// Cách dùng:
//   bun scripts/tmp/fix-fc-warnings.ts start <articleId>   → POST enrich, in jobId
//   bun scripts/tmp/fix-fc-warnings.ts wait <articleId>    → poll job enrich + ảnh,
//       xong → POST translate → poll VI → in trạng thái cuối (factcheck + review + từ)
//   bun scripts/tmp/fix-fc-warnings.ts status              → tổng quan 4 bài
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"

const IDS = [
  ["2c7dbc00-7b7a-4170-83bc-548b40e2858a", "Proposition-Level"],
  ["69326344-0556-4425-9f08-4815df9e5a62", "Semantic-Caching"],
  ["0f33c023-6905-421f-ad76-0c95da2db338", "Custom-RAG"],
  ["1c0de9d6-6fa1-4580-9721-880d267730d5", "SiReRAG"],
] as const

const cmd = process.argv[2] ?? "status"
const arg = process.argv[3] ?? ""

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function latestEnrichJob(articleId: string) {
  const jobs = await db.job.findMany({
    where: { jobType: "enrich" },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { steps: true },
  })
  return jobs.find((j) => j.steps.some((s) => s.idempotentKey.startsWith(`enrich:${articleId}:`)))
}

async function fcSummary(articleId: string) {
  const a = await db.article.findUnique({ where: { id: articleId }, select: { settings: true } })
  return (a?.settings as Record<string, unknown> | null)?.factcheck as Record<string, number> | undefined
}

async function main() {
  if (cmd === "status") {
    for (const [id, tag] of IDS) {
      const a = await db.article.findUnique({
        where: { id },
        select: { title: true, wordCount: true, contentVi: true, status: true, reviews: { select: { total: true, verdict: true } } },
      })
      const fc = await fcSummary(id)
      const job = await latestEnrichJob(id)
      const avg = a && a.reviews.length ? (a.reviews.reduce((s, r) => s + r.total, 0) / a.reviews.length).toFixed(2) : "?"
      console.log(
        `${tag.padEnd(18)} | fc: ${fc ? `${fc.pass}/${fc.claims} pass · ${fc.warn} cảnh báo · ${fc.fail} lỗi` : "(chưa có)"} | review ${avg} | ${a?.wordCount ?? "?"} từ | VI ${a?.contentVi ? "CÓ" : "chưa"} | enrich: ${job ? `${job.status} @ ${job.createdAt.toISOString().slice(11, 16)}` : "chưa có"}`,
      )
    }
    await db.$disconnect()
    return
  }
  if (cmd === "start" && arg) {
    const res = await fetch(`${BASE}/api/articles/${arg}/enrich`, { method: "POST" })
    const body = (await res.json()) as { ok?: boolean; jobId?: string; error?: string }
    console.log(res.ok ? `enrich jobId: ${body.jobId}` : `LỖI ${res.status}: ${body.error}`)
    await db.$disconnect()
    return
  }
  if (cmd === "wait" && arg) {
    const t0 = Date.now()
    // 1) poll job enrich đến khi xong (tối đa 9 phút)
    let job = await latestEnrichJob(arg)
    if (!job) {
      console.log("chưa có job enrich cho bài này")
      await db.$disconnect()
      return
    }
    while (job?.status === "running" && Date.now() - t0 < 9 * 60_000) {
      const step = job.steps.find((s) => s.status === "running")
      console.log(`… job ${job.id.slice(0, 8)} chạy bước ${step?.name ?? "?"} — ${Math.round((Date.now() - t0) / 60000)}'`)
      await sleep(30_000)
      job = await latestEnrichJob(arg)
    }
    console.log(`job enrich: ${job?.status} (${Math.round((Date.now() - t0) / 60000)}')`)
    if (job?.status !== "done") {
      const bad = job?.steps.find((s) => s.status === "failed")
      console.log(`lỗi bước: ${bad?.name} — ${bad?.error?.slice(0, 150) ?? "(không)"}`)
      await db.$disconnect()
      return
    }
    // 2) factcheck sau enrich
    const fc = await fcSummary(arg)
    console.log(`factcheck sau enrich: ${fc ? `${fc.pass}/${fc.claims} pass · ${fc.warn} cảnh báo · ${fc.fail} lỗi` : "(chưa ghi)"}`)
    // 3) VI bị reset sau rewrite → chọc dịch lại
    const a1 = await db.article.findUnique({ where: { id: arg }, select: { contentVi: true, titleVi: true } })
    if (!a1?.contentVi || !a1?.titleVi) {
      const res = await fetch(`${BASE}/api/articles/${arg}/translate`, { method: "POST" })
      const body = (await res.json()) as { ok?: boolean; status?: string }
      console.log(`translate: HTTP ${res.status} — ${body.status ?? ""}`)
      for (let i = 0; i < 12; i++) {
        await sleep(45_000)
        const a = await db.article.findUnique({ where: { id: arg }, select: { contentVi: true, titleVi: true } })
        if (a?.contentVi && a?.titleVi) {
          console.log(`VI xong: ${(a.contentVi ?? "").length} ký tự`)
          break
        }
        console.log(`… dịch VI (${Math.round((i + 1) * 0.75)}')`)
      }
    } else {
      console.log("VI còn tươi — không cần dịch lại")
    }
    // 4) tổng kết
    const fin = await db.article.findUnique({
      where: { id: arg },
      select: { title: true, wordCount: true, contentVi: true, reviews: { select: { total: true, verdict: true } } },
    })
    const fc2 = await fcSummary(arg)
    const avg = fin && fin.reviews.length ? (fin.reviews.reduce((s, r) => s + r.total, 0) / fin.reviews.length).toFixed(2) : "?"
    const imgs = [...(fin?.title ? "" : ""), ""]
    console.log(`\n===== ${fin?.title.slice(0, 70)}`)
    console.log(`  từ: ${fin?.wordCount ?? "?"} | review: ${avg} (${fin?.reviews.map((r) => (r.verdict ? "P" : "F")).join("")}) | VI: ${fin?.contentVi ? "CÓ" : "chưa"}`)
    console.log(`  fc: ${fc2 ? `${fc2.pass}/${fc2.claims} pass · ${fc2.warn} cảnh báo · ${fc2.fail} lỗi · cosine ${fc2.avgSupport ?? "?"}` : "?"}`)
    if (fc2 && fc2.warn === 0 && fc2.fail === 0) console.log("  ✓ SẠCH CẢNH BÁO")
    await db.$disconnect()
    return
  }
  console.log("dùng: start <id> | wait <id> | status")
  await db.$disconnect()
}
main()
