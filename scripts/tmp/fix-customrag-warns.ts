// SỬA 3 CẢNH BÁO CỦA BÀI CUSTOM RAG PIPELINES (tự nghiệm của toà soạn):
// [3] + [4] → Modular RAG (cosine 0.230/0.211 — paper gốc về reconfigurable RAG, đã trong kho)
// [7] câu tự đánh giá của toà soạn → bỏ marker (tự nghiệm không trích paper ngoài), xoá mapping
import { PrismaClient } from "@prisma/client"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
const db = new PrismaClient()

const AID = "0f33c023-6905-421f-ad76-0c95da2db338"

async function main() {
  const mr = await db.source.findFirst({ where: { arxivId: { startsWith: "2407.21059" } } })
  if (!mr) {
    console.log("✗ không có Modular RAG trong kho")
    return
  }
  // 1) mapping [3], [4] → Modular RAG
  for (const no of [3, 4]) {
    const l = await db.articleSource.findFirst({ where: { articleId: AID, citationNo: no } })
    if (l) {
      await db.articleSource.update({ where: { id: l.id }, data: { sourceId: mr.id } })
      console.log(`✓ mapping [${no}] → Modular RAG`)
    }
  }
  // 2) contentMd: References [3]/[4] đổi sang Modular RAG; [7] bỏ marker + dòng
  const a = await db.article.findUnique({ where: { id: AID }, select: { contentMd: true } })
  let md = a?.contentMd ?? ""
  const before = md
  const mrLine =
    "[3] Modular RAG: Transforming RAG Systems into LEGO-like Reconfigurable Frameworks — arXiv (Cornell University) (2024) — arXiv: 2407.21059"
  const mrLine4 =
    "[4] Modular RAG: Transforming RAG Systems into LEGO-like Reconfigurable Frameworks — arXiv (Cornell University) (2024) — arXiv: 2407.21059"
  md = md.split("\n").filter((l) => !l.startsWith("[3] CommunityKG-RAG")).join("\n")
  md = md.split("\n").filter((l) => !l.startsWith("[4] STAR-RAG")).join("\n")
  md = md.split("\n").filter((l) => !l.startsWith("[7] Large Language Model Agents in Dynamic Mine Planning")).join("\n")
  md = md.replace("higher total cost of ownership over time [7].", "higher total cost of ownership over time.")
  md = md.replace(/## References\n/, `## References\n\n${mrLine}\n${mrLine4}\n`)
  md = md.replace(/\n{3,}/g, "\n\n")
  if (md !== before) {
    await db.article.update({ where: { id: AID }, data: { contentMd: md } })
    console.log("✓ contentMd đã cập nhật (References [3]/[4] Modular RAG, bỏ [7])")
  } else {
    console.log("(contentMd không đổi — kiểm tra mô-típ)")
  }
  // 3) xoá mapping [7]
  const del = await db.articleSource.deleteMany({ where: { articleId: AID, citationNo: 7 } })
  console.log(`✓ xoá ${del.count} mapping [7]`)
  // 4) factcheck lại
  const fc = await factCheckArticle(AID)
  const warns = fc.checks.filter((c) => c.status !== "pass")
  console.log(`factcheck: ${fc.failed} LỖI · ${fc.warned} cảnh báo / ${fc.checks.length} claims`)
  for (const w of warns) console.log(`  [${w.citationNo}] ${w.note} — ${w.sourceTitle.slice(0, 60)}`)
  await db.$disconnect()
}
main()
