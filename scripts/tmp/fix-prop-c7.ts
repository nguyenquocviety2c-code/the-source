// BỎ TRÍCH DẪN [7] KHỎI CÂU NGỮ CẢNH (không có nguồn thật sự hỗ trợ — trung thực hơn giữ marker gán nhầm)
// + xoá dòng References + mapping DB + chạy lại factcheck xác nhận sạch.
import { PrismaClient } from "@prisma/client"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
const db = new PrismaClient()

const AID = "2c7dbc00-7b7a-4170-83bc-548b40e2858a"

async function main() {
  // 1) contentMd
  const a = await db.article.findUnique({ where: { id: AID }, select: { contentMd: true } })
  let md = a?.contentMd ?? ""
  const before = md
  md = md.replace("can directly impact outcomes [7].", "can directly impact outcomes.")
  md = md.split("\n").filter((l) => !l.startsWith("[7] SkinMind")).join("\n")
  md = md.replace(/\n{3,}/g, "\n\n")
  if (md !== before) {
    await db.article.update({ where: { id: AID }, data: { contentMd: md } })
    console.log("✓ bỏ marker [7] + dòng References SkinMind")
  } else {
    console.log("(không đổi — kiểm tra mô-típ)")
  }
  // 2) mapping DB
  const del = await db.articleSource.deleteMany({ where: { articleId: AID, citationNo: 7 } })
  console.log(`✓ xoá ${del.count} mapping [7]`)
  // 3) factcheck lại
  const fc = await factCheckArticle(AID)
  const warns = fc.checks.filter((c) => c.status !== "pass")
  console.log(`factcheck: ${fc.failed} LỖI · ${fc.warned} cảnh báo / ${fc.checks.length} claims`)
  for (const w of warns) console.log(`  [${w.citationNo}] ${w.note} — ${w.sourceTitle.slice(0, 60)}`)
  await db.$disconnect()
}
main()
