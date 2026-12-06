// scripts/tmp/fix-vi-11-31.ts — TB 06/12: dịch VI cho bài 11-31 (autoVi chết im trong
// bão 429 — đúng dạng fix-vi-141). Gọi trực tiếp translateArticle (QA CJK +
// heading + tái định vị ảnh có sẵn trong agent writer).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-11-31.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const article = await db.article.findUnique({ where: { id: "c79f2517-70e3-4e38-b8d1-fe84aba8f97b" } })
console.log(`━━━ 11-31 — ${article!.title.slice(0, 60)}`)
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
    data: { title: r.title, contentMd: r.contentMd, wordCount: r.contentMd.split(/\s+/).length },
  })
}
console.log(`XONG: VI ${r.contentMd.split(/\s+/).length} từ · titleVi: ${viTitle.slice(0, 60)}`)
await db.$disconnect()
