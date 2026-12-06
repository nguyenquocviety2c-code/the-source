// Đối chiếu 12 bài pending_gate2 với các bài đã publish/approved/scheduled:
// 1) cùng project (dòng ý định), 2) tương đồng title (token overlap), 3) rubric c6 (so trùng bài cũ)
import { db } from "../../src/lib/db"

const pending = await db.article.findMany({
  where: { status: "pending_gate2", lang: "en" },
  orderBy: { createdAt: "asc" },
  select: { id: true, title: true, slug: true, projectId: true, createdAt: true, wordCount: true },
})
const done = await db.article.findMany({
  where: { status: { in: ["published", "approved", "scheduled"] }, lang: "en" },
  select: { id: true, title: true, slug: true, projectId: true, status: true, publishedAt: true, createdAt: true },
})
console.log(`pending=${pending.length} done=${done.length}`)

const projs = await db.project.findMany({
  select: { id: true, code: true, title: true, status: true, productType: true },
})
const pmap = new Map(projs.map((p) => [p.id, p]))

const STOP = new Set(["a", "an", "the", "in", "of", "for", "and", "or", "to", "vs", "versus", "with", "on", "how", "why", "when", "through", "from", "by", "is", "are", "as"])
const toks = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w))
function overlap(a: string, b: string): number {
  const A = new Set(toks(a)), B = new Set(toks(b))
  let hit = 0
  for (const w of A) if (B.has(w)) hit++
  return hit / Math.min(A.size, B.size)
}

console.log("\n=== SO KHỚP MỖI BÀI PENDING ===")
for (const p of pending) {
  const proj = p.projectId ? pmap.get(p.projectId) : null
  const sameProj = done.filter((d) => d.projectId === p.projectId)
  console.log(`\n■ "${p.title}"`)
  console.log(`  project=${proj?.code ?? "-"} [${proj?.status ?? "-"} ${proj?.productType ?? ""}] tạo=${p.createdAt.toISOString()}`)
  if (sameProj.length) {
    console.log(`  >>> CÙNG PROJECT ĐÃ CÓ ${sameProj.length} BÀI:`)
    for (const s of sameProj) console.log(`      - [${s.status}] "${s.title}" (${s.publishedAt?.toISOString().slice(0, 10) ?? s.createdAt.toISOString().slice(0, 10)})`)
  }
  const near = done.map((d) => ({ d, o: overlap(p.title, d.title) })).filter((x) => x.o >= 0.5).sort((a, b) => b.o - a.o).slice(0, 3)
  if (near.length) {
    console.log(`  >>> TITLE GẦN TRÙNG (${near.map((n) => `${(n.o * 100).toFixed(0)}%`).join(", ")}):`)
    for (const n of near) console.log(`      - [${n.d.status}] "${n.d.title}"`)
  }
  if (!sameProj.length && !near.length) console.log(`  → KHÔNG trùng bài cũ (hướng mới)`)
}

console.log("\n=== RUBRIC C6 (so trùng bài cũ) của các review gắn với bài pending ===")
const reviews = await db.review.findMany({
  where: { articleId: { in: pending.map((p) => p.id) } },
  select: { articleId: true, reviewer: true, scores: true, verdict: true, total: true, notes: true },
})
const amap = new Map(pending.map((p) => [p.id, p]))
for (const r of reviews) {
  const sc = r.scores as Record<string, unknown>
  console.log(`- ${(amap.get(r.articleId)?.title ?? "").slice(0, 60)} ${r.reviewer} total=${r.total} verdict=${r.verdict} c6=${sc?.c6 ?? "?"}`)
}
process.exit(0)
