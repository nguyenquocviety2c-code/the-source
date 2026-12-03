// Rà vị trí lỗi cơ học trong 3 bài mới (chỉ-đọc)
import { db } from "../../src/lib/db"

async function main() {
  // 138: vị trí fence JSON trong EN + đầu block JSON trong VI
  const p138 = await db.project.findUnique({ where: { code: "IDEA-2026-11-138" }, select: { id: true } })
  const a138 = await db.article.findFirst({
    where: { projectId: p138!.id, parentArticleId: null, status: "pending_gate2" },
    select: { contentMd: true, contentVi: true },
  })
  const en = a138!.contentMd ?? ""
  const vi = a138!.contentVi ?? ""
  const fi = en.lastIndexOf("```json")
  console.log("138 EN: lastIndexOf ```json =", fi, "/ len", en.length)
  console.log("138 EN quanh fence:", JSON.stringify(en.slice(fi - 140, fi + 60)))
  const needle = '"claims": ['
  const viClaimIdx = vi.indexOf(needle)
  console.log("138 VI: indexOf claims-json =", viClaimIdx, "/ len", vi.length)
  if (viClaimIdx >= 0) console.log("138 VI quanh đó:", JSON.stringify(vi.slice(Math.max(0, viClaimIdx - 160), viClaimIdx + 80)))
  console.log("138 VI có ```:", vi.includes("```"), "· có citationNo:", vi.includes("citationNo"))

  // 133 VI heading chưa dịch
  const p133 = await db.project.findUnique({ where: { code: "IDEA-2026-11-133" }, select: { id: true } })
  const a133 = await db.article.findFirst({
    where: { projectId: p133!.id, parentArticleId: null, status: "pending_gate2" },
    select: { contentVi: true },
  })
  const vi133 = a133!.contentVi ?? ""
  console.log("\n133 VI có heading '## Datasets and Metrics':", /^##\s+Datasets and Metrics$/m.test(vi133))
  const h133 = vi133.match(/^##\s+(.+)$/gm) ?? []
  console.log("133 VI tất cả heading:", h133.join(" | ").slice(0, 500))
}
main()
  .catch((e) => {
    console.error("LỖI:", e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
