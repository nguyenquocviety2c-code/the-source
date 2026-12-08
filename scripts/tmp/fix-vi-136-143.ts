// scripts/tmp/fix-vi-136-143.ts — TB 07/12: dịch lại VI cho 2 bài a2 (cover nhúng sau khi
// VI cache đã dịch) — pattern fix-vi-143-146. Chạy: (unset DATABASE_URL; bun ...)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const TARGETS = [
  { id: "4eabd06e-91d0-4d73-bb52-7973781d832f", note: "136 Step-Back — VI cache thiếu cover" },
  { id: "f0a2482d-973a-49ca-b98f-13f4313c3e89", note: "143 GPTCache — VI cache thiếu cover" },
]

for (const t of TARGETS) {
  const article = await db.article.findUnique({ where: { id: t.id } })
  if (!article) continue
  console.log(`\n━━━ ${t.note} — ${article.title.slice(0, 60)}`)
  const imgEn = [...(article.contentMd ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  console.log(`  EN: ${imgEn} ảnh · ${article.wordCount ?? "?"} từ · VI cũ ${(article.contentVi ?? "").length} ký tự`)
  if (imgEn === 0) {
    console.log(`  ⏸ EN chưa có ảnh — bỏ qua`)
    continue
  }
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
  }
  const imgVi = [...r.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  const cjk = (r.contentMd.match(/[\u4e00-\u9fff]/g) ?? []).length
  console.log(`  ✅ VI mới ${r.contentMd.length} ký tự · ảnh ${imgVi} · Hán ${cjk} (0 = sạch)`)
}
await db.$disconnect()
