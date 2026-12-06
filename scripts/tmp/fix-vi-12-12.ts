// scripts/tmp/fix-vi-12-12.ts — dịch VI cho bài IDEA-2026-12-12 (autoVi không chạy do
// cover drop làm dừng chuỗi; chạy sau khi cover đã nhúng lại để VI có ảnh đúng chỗ).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-12-12.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const article = await db.article.findUnique({ where: { id: "dabd4ba8-c484-4e67-aaec-4e862ea86f00" } })
console.log(`━━━ 12-12 — ${article!.title?.slice(0, 60)}`)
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
