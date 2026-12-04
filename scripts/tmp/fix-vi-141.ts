// scripts/tmp/fix-vi-141.ts — TB 04/12: dịch VI cho bài 141 (autoVi chết im trong
// bão 429 — đúng dạng 135/136/146). Gọi trực tiếp translateArticle (QA CJK +
// heading + tái định vị ảnh có sẵn trong agent writer).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-141.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const article = await db.article.findUnique({ where: { id: "2c7dbc00-7b7a-4170-83bc-548b40e2858a" } })
console.log(`━━━ 141 — ${article!.title.slice(0, 60)}`)
const imgEn = [...(article!.contentMd ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
console.log(`EN hiện có ${imgEn} dòng ảnh · ${article!.wordCount ?? "?"} từ`)
const r = await translateArticle({
  projectId: article!.projectId ?? "",
  title: article!.title,
  contentMd: article!.contentMd ?? "",
  canonicalUrl: null,
})
const viTitle = r.title.toUpperCase()
await db.article.update({
  where: { id: article!.id },
  data: { contentVi: r.contentMd, titleVi: viTitle, contentViAt: new Date() },
})
const viRow = await db.article.findFirst({ where: { parentArticleId: article!.id, lang: "vi" } })
if (viRow) {
  await db.article.update({
    where: { id: viRow.id },
    data: { title: viTitle, contentMd: r.contentMd, wordCount: article!.wordCount },
  })
  console.log(`✅ VI ${r.contentMd.length} ký tự → cache EN + dòng VI ${viRow.id.slice(0, 8)}`)
} else {
  console.log(`✅ VI ${r.contentMd.length} ký tự → cache EN (pha PUBLISH sẽ tạo dòng VI)`)
}
const imgVi = [...r.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
const cjk = (r.contentMd.match(/[\u4e00-\u9fff]/g) ?? []).length
console.log(`🖼️ ảnh trong VI: ${imgVi} · ký tự Hán: ${cjk} (0 = sạch) · tiêu đề: ${viTitle.slice(0, 55)}`)
await db.$disconnect()
