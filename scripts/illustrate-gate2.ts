// scripts/illustrate-gate2.ts — BB 34: bổ sung ảnh cho 5 bài đã duyệt Cổng 2 trước khi đăng.
// Hoàn cảnh: sandbox reset làm MẤT file PNG trong public/images/articles/ (chưa kịp commit)
// trong khi contentMd vẫn còn dòng ảnh → ảnh vỡ.illustratorArticle() lại idempotent theo
// "có dòng ảnh là bỏ qua" → không tự chữa được.
// Luồng script (chạy tay, dùng đúng agent ILLUSTRATOR của pipeline):
//   1. Với mỗi bài EN: tìm các dòng ảnh ![](…/images/articles/…) trong contentMd
//      - file còn sống      → GIỮ NGUYÊN (không đụng vào)
//      - file đã mất       → XOÁ dòng ảnh + dòng caption "Illustration/Minh hoạ: AI…" liền kề
//   2. Cập nhật contentMd đã dọn vào DB
//   3. Gọi illustrateArticle(id) — agent tự PLAN concept → RENDER (image AI) → QA (VLM)
//      → EMBED vào bài. Idempotent: bài còn ảnh hợp lệ (vd Banking) sẽ skip an toàn.
// Chạy: (unset DATABASE_URL; bun scripts/illustrate-gate2.ts)
import fs from "fs"
import path from "path"
import { db } from "../src/lib/db"
import { illustrateArticle } from "../src/lib/agents/illustrator"

const IMG_PUBLIC_ROOT = path.join(process.cwd(), "public")

const TARGET_PREFIXES = [
  "6dd10cee", // ML Reshaping Social Science (0 ảnh)
  "1d8f8a48", // The Creative Paradox (cover mất file)
  "d964fdfc", // Algorithmic Hiring (cover mất file)
  "3d047a2e", // DML & Sensitivity (deep — cover+s1+s2 mất file)
  "e4b1d022", // AI & Banking (cover còn file — dự kiến skip idempotent)
]

// Xoá các cặp ảnh+caption có file đã mất; trả về md mới + danh sách ref đã xoá
function stripBrokenImages(md: string): { md: string; removed: string[] } {
  const removed: string[] = []
  const lines = md.split("\n")
  const keep: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const m = line.match(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/)
    if (m) {
      const file = path.join(IMG_PUBLIC_ROOT, m[1].replace(/^\//, ""))
      if (!fs.existsSync(file)) {
        removed.push(m[1])
        // bỏ cả dòng caption AI-generation disclosure liền sau (nếu có)
        const next = lines[i + 1]
        if (next && /^\*(Illustration:|Minh hoạ:|Minh hoa:)/i.test(next.trim())) i++
        continue // bỏ dòng ảnh này
      }
    }
    keep.push(line)
  }
  return { md: keep.join("\n"), removed }
}

async function main() {
  for (const prefix of TARGET_PREFIXES) {
    const article = await db.article.findFirst({ where: { id: { startsWith: prefix }, lang: "en" } })
    if (!article) {
      console.log(`❓ ${prefix}: không tìm thấy bài EN`)
      continue
    }
    console.log(`\n━━━ ${article.title.slice(0, 70)} [${article.tier}]`)
    const md = article.contentMd ?? ""
    const { md: cleaned, removed } = stripBrokenImages(md)
    if (removed.length > 0) {
      await db.article.update({
        where: { id: article.id },
        data: { contentMd: cleaned, contentVi: null, titleVi: null, contentViAt: null },
      })
      console.log(`  🧹 đã xoá ${removed.length} dòng ảnh vỡ (file mất):`)
      for (const r of removed) console.log(`     - ${r}`)
    } else {
      console.log(`  ảnh hiện có đều hợp lệ (hoặc không có dòng ảnh nào)`)
    }
    // Agent ILLUSTRATOR: PLAN → RENDER → QA → EMBED (idempotent khi bài còn ảnh sống)
    const t = await illustrateArticle(article.id)
    console.log(`  🎨 illustrate: planned=${t.planned} embedded=${t.embedded} dropped=${t.dropped}${t.skipped ? ` skipped="${t.skipped}"` : ""}`)
    for (const n of t.notes) console.log(`     · ${n}`)
    // kiểm chứng sau cùng
    const after = await db.article.findUnique({ where: { id: article.id } })
    const refs = [...(after?.contentMd ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
    let alive = 0
    for (const r of refs) if (fs.existsSync(path.join(IMG_PUBLIC_ROOT, r.replace(/^\//, "")))) alive++
    console.log(`  ✅ sau chạy: ${refs.length} dòng ảnh, ${alive} file sống trên đĩa`)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
