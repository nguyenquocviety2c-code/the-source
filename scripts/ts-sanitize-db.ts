// DỌN DB 17/11/2026 (chỉ thị TB): bỏ caption ảnh AI ("Illustration: AI-generated
// for The Source" / "Minh hoạ: AI tạo cho The Source") + trọn mục "## AI disclosure"
// / "## Tuyên bố AI" khỏi contentMd (mọi bài) và contentVi (bản dịch cache).
// Chạy: bun scripts/ts-sanitize-db.ts          ( mặc định DRY-RUN — chỉ báo cáo)
//       bun scripts/ts-sanitize-db.ts --apply  ( ghi thật vào DB)
import { PrismaClient } from "@prisma/client"
import { stripBannedParts } from "../src/lib/article-sanitize"

const db = new PrismaClient()
const apply = process.argv.includes("--apply")

const arts = await db.article.findMany({ select: { id: true, slug: true, status: true, lang: true, contentMd: true, contentVi: true } })
let touched = 0
const totals = { captions: 0, disclosures: 0 }
for (const a of arts) {
  const data: { contentMd?: string; contentVi?: string } = {}
  const rEn = stripBannedParts(a.contentMd ?? "")
  if (rEn.contentMd !== a.contentMd) data.contentMd = rEn.contentMd
  if (a.contentVi) {
    const rVi = stripBannedParts(a.contentVi)
    if (rVi.contentMd !== a.contentVi) data.contentVi = rVi.contentMd
    totals.captions += rVi.report.captions
    totals.disclosures += rVi.report.disclosures
  }
  totals.captions += rEn.report.captions
  totals.disclosures += rEn.report.disclosures
  if (Object.keys(data).length === 0) continue
  touched++
  console.log(`${apply ? "APPLY" : "DRY  "} ${a.status.padEnd(15)} ${a.lang} ${a.slug}`)
  console.log(`      ${rEn.report.captions} caption + ${rEn.report.disclosures} disclosure (EN)${a.contentVi ? ` | VI: ${stripBannedParts(a.contentVi).report.captions} caption + ${stripBannedParts(a.contentVi).report.disclosures} disclosure` : ""}`)
  if (apply) await db.article.update({ where: { id: a.id }, data })
}
console.log(`\n${apply ? "ĐÃ GHI" : "DRY-RUN"}: ${touched}/${arts.length} bài bị đụng — bỏ tổng ${totals.captions} caption + ${totals.disclosures} mục AI disclosure`)
await db.$disconnect()
