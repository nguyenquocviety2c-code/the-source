// scripts/retranslate-vi-gate2.ts — BB 34: dịch lại bản VI cho 5 bài đã duyệt Cổng 2.
// Hoàn cảnh: dòng VI trong DB là bản dịch của EN CŨ (trước lượt enrich BB 33) —
// lệch nội dung và thiếu ảnh minh hoạ mới. Bước translate trong pha PUBLISH chỉ
// tạo dòng VI khi THIẾU (existing → skip) nên không tự dịch lại được.
// Script: dịch lại từ EN hiện tại (đã có ảnh) → cập nhật cache contentVi của EN
// + cập nhật trực tiếp dòng VI (title + contentMd) để pha PUBLISH relay đăng bản mới.
// Idempotent theo mốc START: chạy lại sẽ bỏ qua bài đã dịch sau mốc này.
// Chạy: (unset DATABASE_URL; bun scripts/retranslate-vi-gate2.ts)
import { db } from "../src/lib/db"
import { translateArticle } from "../src/lib/agents/writer"

const START = new Date()

const TARGET_PREFIXES = [
  "6dd10cee", // ML Reshaping Social Science
  "1d8f8a48", // The Creative Paradox
  "d964fdfc", // Algorithmic Hiring
  "3d047a2e", // DML & Sensitivity (deep)
  "e4b1d022", // AI & Banking
]

async function main() {
  for (const prefix of TARGET_PREFIXES) {
    const article = await db.article.findFirst({ where: { id: { startsWith: prefix }, lang: "en" } })
    if (!article) {
      console.log(`❓ ${prefix}: không tìm thấy bài EN`)
      continue
    }
    console.log(`\n━━━ ${article.title.slice(0, 70)}`)
    // đã dịch lại sau mốc START (lần chạy trước thành công) → bỏ qua
    if (article.contentViAt && article.contentViAt > START) {
      console.log(`  ⏭️ đã dịch lại ở lượt chạy này (${article.contentViAt.toISOString().slice(11, 19)}) — bỏ qua`)
      continue
    }
    const t = await translateArticle({
      projectId: article.projectId ?? "",
      title: article.title,
      contentMd: article.contentMd ?? "",
      canonicalUrl: null, // canonical Medium chỉ gắn lúc đăng khi bài Medium đã live (BB 29)
    })
    const viTitle = t.title.toUpperCase() // quy ước tiêu đề VI trên blog (như bài live 13/11)
    // 1) cache bản dịch trên bài EN (pha PUBLISH tái dùng, không gọi LLM lần nữa)
    await db.article.update({
      where: { id: article.id },
      data: { contentVi: t.contentMd, titleVi: viTitle, contentViAt: new Date() },
    })
    // 2) cập nhật trực tiếp dòng VI (nếu có) để relay đăng bản mới nhất
    const viRow = await db.article.findFirst({ where: { parentArticleId: article.id, lang: "vi" } })
    if (viRow) {
      await db.article.update({
        where: { id: viRow.id },
        data: { title: viTitle, contentMd: t.contentMd, wordCount: article.wordCount },
      })
      console.log(`  ✅ dịch xong ${t.contentMd.length} ký tự → cập nhật cache EN + dòng VI ${viRow.id.slice(0, 8)}`)
    } else {
      console.log(`  ✅ dịch xong ${t.contentMd.length} ký tự → cache EN (không có dòng VI — pha PUBLISH sẽ tạo)`)
    }
    const imgRefs = [...t.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\//g)].length
    console.log(`  🖼️ ảnh trong bản VI: ${imgRefs} | tiêu đề VI: ${viTitle.slice(0, 60)}`)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
