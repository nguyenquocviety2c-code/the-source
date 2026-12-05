// VÁ MAPPING TRÍCH DẪN [1] CỦA BÀI SiReRAG — claim "SiReRAG employs a collapsing mechanism…"
// phải trích paper gốc SiReRAG (2412.06206, đã bơm vào kho) chứ không phải paper Graph-RAG lịch sử.
// Cập nhật ĐỒNG THỜI: (a) ArticleSource mapping claim↔nguồn, (b) dòng References trong contentMd,
// (c) chạy lại factcheck để tóm tắt mới ghi sạch cảnh báo. Cơ khí thuần — không đổi nội dung claim.
import { PrismaClient } from "@prisma/client"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
const db = new PrismaClient()

const AID = "1c0de9d6-6fa1-4580-9721-880d267730d5"
const OLD_TITLE_PREFIX = "Research on Graph-Retrieval Augmented Generation Based on Historical Text"
const NEW_LINE =
  "[1] SiReRAG: Indexing Similar and Related Information for Multihop Reasoning — arXiv (Cornell University) (2024) — arXiv: 2412.06206"

async function main() {
  const sire = await db.source.findFirst({ where: { arxivId: { startsWith: "2412.06206" } }, select: { id: true, title: true } })
  if (!sire) {
    console.log("✗ không tìm thấy source SiReRAG trong kho")
    return
  }
  // 1) ArticleSource: citation [1] → source SiReRAG (nếu còn trỏ nguồn cũ)
  const link = await db.articleSource.findFirst({
    where: { articleId: AID, citationNo: 1 },
    include: { source: true },
  })
  if (!link) {
    console.log("✗ không có ArticleSource [1]")
    return
  }
  if (link.source.title.startsWith(OLD_TITLE_PREFIX)) {
    await db.articleSource.update({ where: { id: link.id }, data: { sourceId: sire.id } })
    console.log(`✓ mapping [1]: "${link.source.title.slice(0, 50)}…" → SiReRAG (${sire.id.slice(0, 8)})`)
  } else {
    console.log(`[1] đã trỏ: ${link.source.title.slice(0, 60)} — kiểm tra lại`)
  }
  // 2) contentMd References — dòng [1]
  const a = await db.article.findUnique({ where: { id: AID }, select: { contentMd: true } })
  const md = a?.contentMd ?? ""
  const re = /\[1\] Research on Graph-Retrieval Augmented Generation[^\n]*/
  if (re.test(md)) {
    const md2 = md.replace(re, NEW_LINE)
    await db.article.update({ where: { id: AID }, data: { contentMd: md2 } })
    console.log("✓ References [1] trong contentMd đã đổi sang SiReRAG")
  } else {
    console.log("(dòng References [1] không khớp mô-típ cũ — không đổi)")
  }
  // 3) chạy lại factcheck ghi tóm tắt mới
  const fc = await factCheckArticle(AID)
  const warns = fc.checks.filter((c) => c.status !== "pass")
  console.log(`factcheck: ${fc.failed} LỖI · ${fc.warned} cảnh báo / ${fc.checks.length} claims`)
  for (const w of warns) console.log(`  [${w.citationNo}] ${w.note} — ${w.sourceTitle.slice(0, 60)}`)
  await db.$disconnect()
}
main()
