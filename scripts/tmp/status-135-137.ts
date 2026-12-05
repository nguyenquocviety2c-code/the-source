// Kiểm tra trạng thái 3 charter IDEA-135/136/137 (Search-o1, Step-back, SiReRAG)
// + job research đang chạy + hàng chờ Gate 2 hiện tại.
import { db } from "../../src/lib/db"

console.log("═══ 1. BA CHARTER MỚI ═══")
for (const code of ["IDEA-2026-11-135", "IDEA-2026-11-136", "IDEA-2026-11-137"]) {
  const p = await db.project.findUnique({
    where: { code },
    select: {
      id: true, title: true, status: true, charterNote: true, scopeIn: true,
      domain: true, llmBudget: true, llmUsed: true, createdAt: true,
      book: { select: { slug: true } },
      chapter: { select: { order: true, title: true } },
    },
  })
  if (!p) {
    console.log(`[${code}] ✗ KHÔNG TỒN TẠI`)
    continue
  }
  console.log(`\n[${code}] ${p.title}`)
  console.log(`  trạng thái: ${p.status} · domain ${p.domain} · sách ${p.book?.slug ?? "-"} · chương ${p.chapter?.order} ${p.chapter?.title?.slice(0, 60) ?? "-"}`)
  console.log(`  charterNote: ${p.charterNote?.slice(0, 400)}`)
  console.log(`  scopeIn: ${p.scopeIn?.slice(0, 300)}`)
  const jobs = await db.job.findMany({
    where: { projectId: p.id },
    orderBy: { createdAt: "desc" }, take: 3,
    select: { jobType: true, status: true, createdAt: true, finishedAt: true },
  })
  for (const j of jobs) console.log(`  job ${j.jobType}: ${j.status} (${j.createdAt.toISOString().slice(0, 16)}${j.finishedAt ? " → " + j.finishedAt.toISOString().slice(11, 16) : ""})`)
  const arts = await db.article.findMany({
    where: { projectId: p.id, parentArticleId: null },
    select: { status: true, title: true, wordCount: true, createdAt: true },
  })
  for (const a of arts) console.log(`  bài: ${a.status} · ${a.wordCount ?? "?"} từ — ${a.title.slice(0, 80)}`)
  if (!arts.length) console.log("  bài: (chưa có)")
}

console.log("\n═══ 2. JOB RESEARCH ĐANG CHẠY ═══")
const running = await db.job.findMany({
  where: { status: "running" },
  select: { id: true, jobType: true, projectId: true, createdAt: true },
})
if (!running.length) console.log("(không có job nào đang chạy)")
for (const j of running) {
  const rp = await db.project.findUnique({ where: { id: j.projectId ?? "" }, select: { code: true } })
  const step = await db.jobStep.findFirst({ where: { jobId: j.id, status: "running" }, select: { name: true } })
  console.log(`job ${j.id.slice(0, 8)} [${j.jobType}] ${rp?.code ?? "?"} — đang chạy bước ${step?.name ?? "?"} (từ ${j.createdAt.toISOString().slice(11, 16)} UTC)`)
}

console.log("\n═══ 3. HÀNG CHỜ GATE 2 HIỆN TẠI ═══")
const g2 = await db.article.findMany({
  where: { status: "pending_gate2", parentArticleId: null },
  orderBy: { createdAt: "asc" },
  select: { title: true, wordCount: true, createdAt: true, project: { select: { code: true } } },
})
for (const a of g2) console.log(`  · [${a.project?.code ?? "?"}] ${a.wordCount ?? "?"} từ — ${a.title.slice(0, 80)}`)
console.log(`  tổng: ${g2.length} bài`)

await db.$disconnect()
