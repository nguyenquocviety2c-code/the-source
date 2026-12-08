// Kiểm tra trạng thái ảnh của toàn bộ bài ở Cổng 2 (pending_gate2)
// Chạy: (unset DATABASE_URL; bun scripts/tmp/gate2-image-status.ts)
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"

const IMG_PUBLIC_ROOT = path.join(process.cwd(), "public")

async function main() {
  const arts = await db.article.findMany({
    where: { status: "pending_gate2" },
    orderBy: [{ updatedAt: "asc" }],
  })
  console.log(`Tổng số bài ở pending_gate2: ${arts.length}\n`)

  const projectIds = [...new Set(arts.map((a) => a.projectId).filter((x): x is string => !!x))]
  const projects = await db.project.findMany({ where: { id: { in: projectIds } } })
  const pmap = new Map(projects.map((p) => [p.id, p]))

  for (const a of arts) {
    const md = a.contentMd ?? ""
    const refs = [...md.matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
    let alive = 0
    for (const r of refs) if (fs.existsSync(path.join(IMG_PUBLIC_ROOT, r.replace(/^\//, "")))) alive++
    const p = a.projectId ? pmap.get(a.projectId) : null
    const vi = a.contentVi ? (a.contentVi.includes("/images/articles/") ? "VI-có-ảnh" : "VI-không-ảnh") : "VI-chưa-dịch"
    console.log(
      `${a.id.slice(0, 8)} | ${a.tier?.padEnd(5)} | ${refs.length} ref/${alive} sống | ${vi.padEnd(12)} | budget ${p ? `${p.llmUsed}/${p.llmBudget}` : "n/a"} | ${(p?.name ?? "?").slice(0, 38).padEnd(38)} | ${a.title.slice(0, 52)}`,
    )
  }
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
