// Xem nhanh job mới nhất của IDEA-137: trạng thái + từng bước + lỗi nếu có
import { db } from "../../src/lib/db"

const p = await db.project.findUnique({
  where: { code: "IDEA-2026-11-137" },
  select: { id: true, status: true },
})
if (!p) throw new Error("không tìm thấy IDEA-137")

const job = await db.job.findFirst({
  where: { jobType: "research", projectId: p.id },
  orderBy: { createdAt: "desc" },
  include: { steps: true },
})
if (job) {
  console.log(`job ${job.id.slice(0, 8)} — ${job.status} · tạo ${job.createdAt.toISOString().slice(11, 19)} · đóng ${job.finishedAt?.toISOString().slice(11, 19) ?? "-"}`)
  for (const s of job.steps.sort((a, b) => a.stepNo - b.stepNo)) {
    console.log(`  #${s.stepNo} ${s.name.padEnd(28)} ${s.status.padEnd(8)} ${s.error ? "· " + s.error.slice(0, 160) : ""}`)
  }
} else {
  console.log("không có job nào")
}

const arts = await db.article.findMany({
  where: { projectId: p.id, parentArticleId: null },
  select: { status: true, title: true, wordCount: true, contentVi: true, titleVi: true },
})
for (const a of arts) {
  console.log(`\nbài: ${a.status} · ${a.wordCount ?? "?"} từ — ${a.title.slice(0, 70)}`)
  console.log(`  contentVi: ${a.contentVi ? a.contentVi.length + " ký tự" : "—"} · titleVi: ${a.titleVi ? a.titleVi.slice(0, 60) : "—"}`)
}
await db.$disconnect()
