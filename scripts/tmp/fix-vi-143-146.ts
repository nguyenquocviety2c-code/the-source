// scripts/tmp/fix-vi-143-146.ts — TB 04/12: dịch lại bản VI cho 2 bài mới lên Cổng 2
//   - 143 (69326344…): VI dịch lúc 07:28 TRƯỚC khi cover được nhúng lại (bão 429
//     làm illustrator drop lượt đầu) → bản VI thiếu ảnh → dịch lại kèm ảnh
//   - 146 (221e6d88…): autoVi chết im trong bão 429 (đúng dạng 135/136 sáng nay)
//     → chưa có VI → dịch thẳng từ EN đã có ảnh
// Pattern: fix-vi-135-136 / retranslate-vi-gate2 — gọi trực tiếp translateArticle
// (QA CJK + heading + tái định vị ảnh có sẵn trong agent writer).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-143-146.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const TARGETS = [
  { prefix: "69326344", note: "143 — VI cũ thiếu ảnh (ảnh nhúng sau)" },
  { prefix: "221e6d88", note: "146 — autoVi chết trong bão 429" },
]

for (const t of TARGETS) {
  const article = await db.article.findFirst({ where: { id: { startsWith: t.prefix }, lang: "en" } })
  if (!article) {
    console.log(`❓ ${t.prefix}: không tìm thấy`)
    continue
  }
  console.log(`\n━━━ ${t.note} — ${article.title.slice(0, 60)}`)
  const imgEn = [...(article.contentMd ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  console.log(`  EN hiện có ${imgEn} dòng ảnh · ${article.wordCount ?? "?"} từ`)
  const r = await translateArticle({
    projectId: article.projectId ?? "",
    title: article.title,
    contentMd: article.contentMd ?? "",
    canonicalUrl: null,
  })
  const viTitle = r.title.toUpperCase()
  await db.article.update({
    where: { id: article.id },
    data: { contentVi: r.contentMd, titleVi: viTitle, contentViAt: new Date() },
  })
  const viRow = await db.article.findFirst({ where: { parentArticleId: article.id, lang: "vi" } })
  if (viRow) {
    await db.article.update({
      where: { id: viRow.id },
      data: { title: viTitle, contentMd: r.contentMd, wordCount: article.wordCount },
    })
    console.log(`  ✅ VI ${r.contentMd.length} ký tự → cache EN + dòng VI ${viRow.id.slice(0, 8)}`)
  } else {
    console.log(`  ✅ VI ${r.contentMd.length} ký tự → cache EN (pha PUBLISH sẽ tạo dòng VI)`)
  }
  const imgVi = [...r.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  const cjk = (r.contentMd.match(/[\u4e00-\u9fff]/g) ?? []).length
  console.log(`  🖼️ ảnh trong VI: ${imgVi} · ký tự Hán: ${cjk} (0 = sạch) · tiêu đề: ${viTitle.slice(0, 55)}`)
}
await db.$disconnect()
