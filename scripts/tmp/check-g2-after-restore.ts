// Kiểm tra trạng thái ảnh + VI của bài pending_gate2 — đọc trực tiếp DB (schema mới: ảnh nằm trong contentMd)
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

const KEYS: Array<[string, string]> = [
  ["pause-reason-search-resume", "135"],
  ["step-back-prompting", "136"],
  ["sirerag", "137"],
  ["semantic-caching", "143"],
  ["dragin", "133"],
]

async function main() {
  const arts = await db.article.findMany({
    where: { status: "pending_gate2" },
    select: {
      id: true,
      slug: true,
      title: true,
      titleVi: true,
      status: true,
      contentMd: true,
      contentVi: true,
      updatedAt: true,
      createdAt: true,
    },
    orderBy: { updatedAt: "desc" },
  })
  console.log("Tổng pending_gate2:", arts.length)
  for (const a of arts) {
    const tag = KEYS.find(([k]) => a.slug.includes(k))?.[1] ?? a.slug.slice(0, 16)
    const md = a.contentMd ?? ""
    const vi = a.contentVi ?? ""
    const mdImgs = [...md.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1])
    const viImgs = [...vi.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1])
    console.log(`=== IDEA-${tag} | ${a.title.slice(0, 60)}`)
    console.log(
      `   createdAt: ${a.createdAt.toISOString().slice(0, 19)} | updatedAt: ${a.updatedAt.toISOString().slice(0, 19)}`,
    )
    console.log(
      `   titleVi: ${a.titleVi ? "CÓ" : "không"} | contentVi: ${vi.length} chars | VI có ${viImgs.length} ảnh`,
    )
    console.log(`   contentMd: ${md.length} chars | EN có ${mdImgs.length} ảnh`)
    for (const u of mdImgs.slice(0, 3)) console.log(`      → ${u.slice(0, 80)}`)
  }
  await db.$disconnect()
}
main()
