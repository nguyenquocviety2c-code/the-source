// scripts/tmp/fix-vi-17-8-9.ts — TB 07/12: sửa bản VI cho 3 charter ch9 Bảo mật
//   - 17 (26629405…? — bài đã đủ VI cache kèm ảnh khi đóng gói) → chỉ kiểm
//   - 8  (7234a67d…): autoVi chết im sau khi fetch bị cắt → dịch mới (cover đã có sẵn)
//   - 9  (cf250842…): cover chết im → vừa minh hoạ tay xong → dịch mới kèm ảnh
// Pattern: fix-vi-143-146 / fix-vi-75-15-16 — gọi translateArticle (QA CJK + heading + giữ ảnh).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-vi-17-8-9.ts)
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const TARGETS = [
  { id: "7234a67d-f09b-4f53-ad0f-a5abea2a4963", note: "8 — autoVi chết sau fetch-cắt → dịch mới", force: true },
  { id: "cf250842-c32e-45e8-b8e2-95f0a29ae53c", note: "9 — cover minh hoạ tay xong → dịch mới kèm ảnh", force: true },
]

for (const t of TARGETS) {
  const article = await db.article.findUnique({ where: { id: t.id } })
  if (!article) {
    console.log(`❓ ${t.id.slice(0, 8)}: không tìm thấy`)
    continue
  }
  console.log(`\n━━━ ${t.note} — ${article.title.slice(0, 60)}`)
  const imgEn = [...(article.contentMd ?? "").matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
  console.log(`  EN: ${imgEn} ảnh · ${article.wordCount ?? "?"} từ · cache VI cũ: ${(article.contentVi ?? "").length} ký tự`)
  if (!t.force && article.contentVi) {
    console.log(`  ✅ VI cache đã có — bỏ qua`)
    continue
  }
  if (t.force && imgEn === 0) {
    console.log(`  ⏸ EN chưa có ảnh — chạy illustrate trước rồi quay lại`)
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
