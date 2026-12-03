// Kiểm tra bài RAPTOR + trạng thái ảnh + gate2 charters (chỉ đọc)
import { db } from "../../src/lib/db"
import { IMAGE_LINE_RE } from "../../src/lib/agents/illustrator"

async function main() {
  const arts = await db.article.findMany({
    where: { OR: [{ title: { contains: "RAPTOR", mode: "insensitive" } }, { slug: { contains: "raptor", mode: "insensitive" } }] },
    select: {
      id: true, slug: true, title: true, lang: true, status: true, tier: true,
      projectId: true, parentArticleId: true, updatedAt: true,
    },
  })
  console.log("== BÀI RAPTOR ==")
  for (const a of arts) console.log(JSON.stringify(a))
  for (const a of arts) {
    if (a.lang !== "en") continue
    const full = await db.article.findUnique({ where: { id: a.id }, select: { contentMd: true } })
    const hasImg = full?.contentMd ? IMAGE_LINE_RE.test(full.contentMd) : false
    const scheds = await db.publishSchedule.findMany({ where: { articleId: a.id }, select: { platform: true, status: true, remoteId: true, note: true } })
    console.log(`EN bài có ảnh? ${hasImg} — sched:`, JSON.stringify(scheds))
  }
  console.log("\n== CHARTERS pending_gate2 ==")
  const charters = await db.charter.findMany({
    where: { status: "pending_gate2" },
    select: { id: true, title: true, status: true, createdAt: true },
  })
  for (const c of charters) console.log(`- ${c.title} (${c.id})`)
  console.log("\n== Đếm theo trạng thái ==")
  const grouped = await db.charter.groupBy({ by: ["status"], _count: true })
  console.log(JSON.stringify(grouped))
}

main()
  .catch((e) => { console.error("LỖI:", e); process.exit(1) })
  .finally(() => db.$disconnect())
