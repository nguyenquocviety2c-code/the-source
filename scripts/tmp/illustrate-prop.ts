// Chạy ILLUSTRATOR cho bài Proposition-Level (research rewrite làm ảnh trượt QA garbled)
// Tối đa 5 vòng — mỗi vòng plan mới đến khi qua QA VLM.
import { illustrateArticle } from "../../src/lib/agents/illustrator"
import { db } from "../../src/lib/db"

const AID = "2c7dbc00-7b7a-4170-83bc-548b40e2858a"
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  for (let round = 1; round <= 5; round++) {
    const r = await illustrateArticle(AID)
    console.log(`vòng ${round}: planned ${r.planned} · embedded ${r.embedded} · dropped ${r.dropped} · ${r.skipped ?? ""}`)
    for (const n of r.notes) console.log(`   note: ${n.slice(0, 120)}`)
    if (r.embedded > 0) {
      const a = await db.article.findUnique({ where: { id: AID }, select: { contentMd: true } })
      const imgs = (a?.contentMd ?? "").match(/!\[[^\]]*\]\(\/images\/articles\//g) ?? []
      console.log(`✓ ảnh đã nhúng: ${imgs.length}`)
      break
    }
    await sleep(120_000) // nghỉ giữa vòng (tránh bão 429)
  }
  await db.$disconnect()
}
main()
