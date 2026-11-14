// scripts/repair-vi-full.ts — BB 34.1: dịch LẠI toàn diện 6 bản VI (5 bài mới + 1 bài cũ 13/11).
// Lý do: 6/6 bản VI live đều CỤT giữa chừng (translateArticle cũ gọi GLM 1 lần cho cả bài
// ~25k ký tự → đụng trần output token) + sai thuật ngữ hệ thống ("AI sinh thách",
// "mạo chừ", "tác quyền", "thiên tài độc thân", "tín dụng sáng tạo", "hai máy học kép"…).
// Dùng translateArticle MỚI (dịch chunk theo mục + glossary + vá hậu kiểm + QA đủ heading
// + tái định vị ảnh deterministic).
// Idempotent theo FRESH_SINCE: bài đã dịch lại sau mốc này (bản trong cache EN còn tươi)
// → KHÔNG gọi LLM lần nữa, chỉ tái định vị ảnh + ghi lại DB.
// Nhịp 45 giây giữa các bài — chống 429 rate limit API.
// Chạy: (unset DATABASE_URL; bun scripts/repair-vi-full.ts)
import { db } from "../src/lib/db"
import { translateArticle, repositionViImages, VI_TERM_RULES } from "../src/lib/agents/writer"

const FRESH_SINCE = new Date("2026-11-14T20:00:00Z") // mốc bắt đầu đợt sửa này (chỉ Algorithmic 20:40 + DML 20:41 là tươi)

const TARGETS = [
  "6dd10cee", // EN ML Reshaping Social Science
  "1d8f8a48", // EN The Creative Paradox
  "d964fdfc", // EN Algorithmic Hiring
  "3d047a2e", // EN DML & Sensitivity (deep)
  "e4b1d022", // EN AI & Banking
  "9eef3915", // EN What-ML (bài live cũ 13/11 — VI cũng cụt ở phụ lục)
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  for (const [idx, prefix] of TARGETS.entries()) {
    if (idx > 0) await sleep(45000) // nhịp chống 429
    const en = await db.article.findFirst({ where: { id: { startsWith: prefix }, lang: "en" } })
    if (!en) {
      console.log(`❓ ${prefix}: không tìm thấy bài EN`)
      continue
    }
    console.log(`\n━━━ ${en.title.slice(0, 72)}`)
    const enHeadings = ((en.contentMd ?? "").match(/^##\s/gm) || []).length
    // bản dịch tươi từ lượt chạy trước của đợt này → tái dùng, không tốn LLM call
    const fresh =
      en.contentViAt && en.contentViAt > FRESH_SINCE && !!(en.contentVi && en.titleVi)
    let t: { title: string; contentMd: string }
    if (fresh) {
      // chỉ tái định vị ảnh trên bản đã dịch (lỗi ảnh trùng/sai vị trí)
      const viRow = await db.article.findFirst({ where: { parentArticleId: en.id, lang: "vi" } })
      const viMd = viRow?.contentMd ?? en.contentVi!
      const re = repositionViImages(en.contentMd ?? "", viMd)
      t = { title: en.titleVi!, contentMd: viRow ? viMd : re.contentMd }
      if (viRow) {
        // bản trong dòng VI: dọn ảnh rồi tái định vị lại từ đầu cho chắc
        const re2 = repositionViImages(en.contentMd ?? "", viMd)
        t.contentMd = re2.contentMd
      } else {
        t.contentMd = re.contentMd
      }
      console.log(`  ♻️ tái dùng bản dịch tươi (${FRESH_SINCE.toISOString().slice(0, 10)}+) — chỉ tái định vị ảnh`)
    } else {
      try {
        t = await translateArticle({
          projectId: en.projectId ?? "",
          title: en.title,
          contentMd: en.contentMd ?? "",
          canonicalUrl: null,
        })
      } catch (e) {
        console.log(`  ❌ Translator ném lỗi: ${(e as Error).message.slice(0, 130)}`)
        continue
      }
    }
    // quét lỗi thuật ngữ còn sót (sau vá hậu kiểm phải = 0)
    let leftover = 0
    for (const [re] of VI_TERM_RULES) {
      leftover += (t.contentMd.match(re) || []).length
    }
    const imgRefs = [...t.contentMd.matchAll(/!\[[^\]]*\]\(\/images\/articles\/[^)]+\)/g)].map((m) => m[0])
    const uniqImgs = new Set(imgRefs).size
    const enImgs = ((en.contentMd ?? "").match(/!\[[^\]]*\]\(\/images\/articles\/[^)]+\)/g) || []).length
    const viHeadings = (t.contentMd.match(/^##\s/gm) || []).length
    const lastLine = t.contentMd.trim().split("\n").slice(-1)[0]
    const ratio = ((t.contentMd.length / Math.max(1, (en.contentMd ?? "").length)) * 100).toFixed(0)
    console.log(`  Tiêu đề VI: ${t.title}`)
    console.log(`  ${t.contentMd.length} ký tự (${ratio}% EN) · ${viHeadings}/${enHeadings} mục · ảnh ${imgRefs.length} dòng/${uniqImgs} duy nhất (EN: ${enImgs}) · thuật ngữ sai sót: ${leftover}`)
    console.log(`  Dòng cuối: "${lastLine.slice(0, 90)}"`)
    if (leftover > 0 || viHeadings !== enHeadings || uniqImgs !== enImgs) {
      console.log(`  ⛔ KHÔNG cập nhật DB — còn vấn đề, xem lại!`)
      continue
    }
    const viRow = await db.article.findFirst({ where: { parentArticleId: en.id, lang: "vi" } })
    if (viRow) {
      await db.article.update({
        where: { id: viRow.id },
        data: { title: t.title, contentMd: t.contentMd, wordCount: en.wordCount },
      })
      console.log(`  ✅ cập nhật dòng VI ${viRow.id.slice(0, 8)}`)
    } else {
      console.log(`  ⚠️ không có dòng VI — chỉ cập nhật cache EN`)
    }
    await db.article.update({
      where: { id: en.id },
      data: { contentVi: t.contentMd, titleVi: t.title, contentViAt: new Date() },
    })
    console.log(`  ✅ cập nhật cache EN (contentVi + titleVi)`)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
