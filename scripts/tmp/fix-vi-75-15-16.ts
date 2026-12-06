// scripts/tmp/fix-vi-75-15-16.ts — TB 06/12: sửa bản VI cho 3 charter cuối danh sách chốt
//   - 75 (4cd932ba…): cover nhúng SAU khi VI cache đã dịch (trễ vì bão 429) → dịch LẠI kèm ảnh
//   - 16 (0e52acd8…): autoVi chết im trong bão 429 → dịch thẳng từ EN đã có ảnh
//   - 15 (34862933…): cache VI đã đủ ảnh → chỉ soát và ghi nhận (không dịch lại)
// Pattern: fix-vi-143-146 — gọi translateArticle (QA CJK + heading + giữ ảnh có sẵn).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-75-15-16.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const TARGETS = [
  { id: "4cd932ba-0974-4bdf-8806-c25faecb0758", note: "75 — VI cache dịch trước cover → dịch lại kèm ảnh", force: true },
  { id: "0e52acd8-8c9c-43de-92dd-d972a97db8da", note: "16 — autoVi chết trong bão 429 → dịch mới", force: true },
  { id: "34862933-5425-47e4-a231-34703c784f0d", note: "15 — VI cache đã đủ → chỉ kiểm", force: false },
]

for (const t of TARGETS) {
  const article = await db.article.findUnique({ where: { id: t.id } })
  if (!article) {
    console.log(`❓ ${t.id.slice(0, 8)}: không tìm thấy`)
    continue
  }
  console.log(`\n━━━ ${t.note} — ${article.title.slice(0, 60)}`)
  const imgEn = [...(article.contentMd ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  const cacheImg = [...(article.contentVi ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  console.log(`  EN: ${imgEn} ảnh · ${article.wordCount ?? "?"} từ · cache VI: ${(article.contentVi ?? "").length} ký tự, ${cacheImg} ảnh`)
  if (!t.force && article.contentVi && cacheImg >= imgEn) {
    console.log(`  ✅ VI cache đã đủ ảnh — bỏ qua dịch lại`)
    continue
  }
  if (t.force && imgEn === 0) {
    console.log(`  ⏸ EN chưa có ảnh (illustrator đang chạy nền) — tạm bỏ qua, chạy lại sau`)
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
    console.log(`  ✅ VI ${r.contentMd.length} ký tự → cache EN + dòng VI ${viRow.id.slice(0, 8)}`)
  } else {
    console.log(`  ✅ VI ${r.contentMd.length} ký tự → cache EN (pha PUBLISH sẽ tạo dòng VI)`)
  }
  const imgVi = [...r.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  const cjk = (r.contentMd.match(/[\u4e00-\u9fff]/g) ?? []).length
  console.log(`  🖼️ ảnh trong VI: ${imgVi} · ký tự Hán: ${cjk} (0 = sạch) · tiêu đề: ${viTitle.slice(0, 55)}`)
}
await db.$disconnect()
