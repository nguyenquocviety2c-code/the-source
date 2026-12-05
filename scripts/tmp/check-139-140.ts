// Kiểm chi tiết 2 bài mới 139/140: ảnh, VI, review từng giám khảo
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

const SLUGS = ["hipporag-2-integrating", "graph-neural-networks-vs-personalized-pagerank"]

async function main() {
  for (const s of SLUGS) {
    const a = await db.article.findFirst({
      where: { slug: { startsWith: s } },
      select: {
        id: true, slug: true, title: true, titleVi: true, status: true,
        contentMd: true, contentVi: true, viReviewedAt: true, updatedAt: true,
        reviews: { select: { reviewer: true, total: true, verdict: true } },
      },
    })
    if (!a) {
      console.log(`[${s}] ✗ không tìm thấy bài`)
      continue
    }
    const md = a.contentMd ?? ""
    const vi = a.contentVi ?? ""
    const mdImgs = [...md.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1])
    console.log(`===== ${a.title.slice(0, 75)}`)
    console.log(`  status: ${a.status} | slug: ${a.slug.slice(0, 50)}`)
    console.log(`  EN: ${md.length} chars · ${mdImgs.length} ảnh nhúng → ${mdImgs[0]?.slice(0, 60) ?? "(không có)"}`)
    console.log(`  VI: titleVi=${a.titleVi ? "CÓ" : "chưa"} · contentVi=${vi.length} chars · ${[...vi.matchAll(/!\[[^\]]*\]\(/g)].length} ảnh · viReviewedAt=${a.viReviewedAt?.toISOString().slice(11, 16) ?? "chưa"}`)
    for (const r of a.reviews) console.log(`  review ${r.reviewer}: ${r.total.toFixed(2)} ${r.verdict ? "PASS" : "FAIL"}`)
  }
  await db.$disconnect()
}
main()
