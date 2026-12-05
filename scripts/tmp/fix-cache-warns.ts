// SỬA 2 CẢNH BÁO CUỐI CỦA BÀI SEMANTIC CACHING (ngoại khoa — thuần cơ khi):
// 1) [4] mmRAG → GPTCache (cosine 0.277 — paper gốc về similarity threshold, đã trong kho)
//    + đổi dòng References [4]
// 2) Câu "power-law distribution" là số liệu bịa (nguồn MemOnce không nói điều này)
//    → xóa câu bịa + bỏ marker [9], lấy "This variation suggests" thay "This distribution suggests"
//    → xóa mapping [9] + dòng References [9] (MemOnce còn đúng ở [8])
import { PrismaClient } from "@prisma/client"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
const db = new PrismaClient()

const AID = "69326344-0556-4425-9f08-4815df9e5a62"

async function main() {
  const gp = await db.source.findUnique({ where: { doi: "10.18653/v1/2023.nlposs-1.24" } })
  if (!gp) {
    console.log("✗ không có GPTCache trong kho")
    return
  }
  // 1) mapping [4] → GPTCache
  const l4 = await db.articleSource.findFirst({ where: { articleId: AID, citationNo: 4 } })
  if (l4) {
    await db.articleSource.update({ where: { id: l4.id }, data: { sourceId: gp.id } })
    console.log("✓ mapping [4] → GPTCache")
  }
  // 2) contentMd
  const a = await db.article.findUnique({ where: { id: AID }, select: { contentMd: true } })
  let md = a?.contentMd ?? ""
  const before = md
  md = md.replace(
    "Domain-specific implementations indicate that optimal thresholds often follow a power-law distribution, with most queries benefiting from moderate similarity thresholds while a small subset requires either very strict or very permissive matching [9]. This distribution suggests",
    "This variation suggests",
  )
  md = md.split("\n").filter((l) => !l.startsWith("[4] mmRAG")).join("\n")
  md = md.split("\n").filter((l) => !l.startsWith("[9] MemOnce")).join("\n")
  md = md.replace(/\n{3,}/g, "\n\n")
  const gpLine =
    "[4] GPTCache: An Open-Source Semantic Cache for LLM Applications Enabling Faster Answers and Safer Inference — NLPOSS Workshop at EMNLP 2023 (2023) — DOI: 10.18653/v1/2023.nlposs-1.24"
  md = md.replace(
    /## References\n/,
    `## References\n\n${gpLine}\n`,
  )
  if (md !== before) {
    await db.article.update({ where: { id: AID }, data: { contentMd: md } })
    console.log("✓ contentMd: bỏ câu power-law, đổi References [4]→GPTCache, xoá dòng [9]")
  } else {
    console.log("(contentMd không đổi — kiểm tra mô-típ)")
  }
  // 3) xoá mapping [9]
  const del = await db.articleSource.deleteMany({ where: { articleId: AID, citationNo: 9 } })
  console.log(`✓ xoá ${del.count} mapping [9]`)
  // 4) factcheck lại
  const fc = await factCheckArticle(AID)
  const warns = fc.checks.filter((c) => c.status !== "pass")
  console.log(`factcheck: ${fc.failed} LỖI · ${fc.warned} cảnh báo / ${fc.checks.length} claims`)
  for (const w of warns) console.log(`  [${w.citationNo}] ${w.note} — ${w.sourceTitle.slice(0, 60)}`)
  await db.$disconnect()
}
main()
