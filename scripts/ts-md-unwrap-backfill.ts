// BACKFIX 23/11/2026 — lột fence wrapper "```markdown … ```" khỏi contentMd
// (bài RAGS-01 "Why LLM-Generated Document Embeddings… Outperform…" hiện dạng
// Markdown thô ở Cổng 2: Writer 16/11 lưu thẳng output GLM bị bọc fence).
// Idempotent: chạy lại không đổi gì thêm — stripWrapperFence chỉ lột khi bài
// thực sự bị bọc. Tính lại wordCount cho bài đã lột (đếm như Writer vẫn đếm).
// Chạy: unset DATABASE_URL && bun run --env-file=.env scripts/ts-md-unwrap-backfill.ts
import { PrismaClient } from "@prisma/client"
import { stripWrapperFence } from "../src/lib/article-sanitize"
import { countWords } from "../src/lib/agents/writer"

const db = new PrismaClient()

async function main() {
  const articles = await db.article.findMany({
    select: { id: true, slug: true, title: true, wordCount: true, contentMd: true, contentVi: true },
  })
  let fixed = 0
  for (const a of articles) {
    const en = stripWrapperFence(a.contentMd ?? "")
    const vi = stripWrapperFence(a.contentVi ?? "")
    if (!en.stripped && !vi.stripped) continue
    const data: { contentMd?: string; contentVi?: string; wordCount?: number } = {}
    if (en.stripped) {
      data.contentMd = en.contentMd
      data.wordCount = countWords(en.contentMd)
      console.log(`[UNWRAP-EN] ${a.slug} — ${a.contentMd?.length}→${en.contentMd.length} ký tự, wordCount ${a.wordCount}→${data.wordCount}`)
    }
    if (vi.stripped) {
      data.contentVi = vi.contentMd
      console.log(`[UNWRAP-VI] ${a.slug} — ${a.contentVi?.length}→${vi.contentMd.length} ký tự`)
    }
    await db.article.update({ where: { id: a.id }, data })
    fixed++
  }
  console.log(fixed === 0 ? "Sạch — không bài nào bị bọc fence." : `Đã lột fence ${fixed} bài.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
