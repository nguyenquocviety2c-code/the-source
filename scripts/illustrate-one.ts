// THE SOURCE — minh hoạ 1 bài (chạy tay 1 lần, UI-ILL · BB 28)
// Cách chạy: DATABASE_URL=$(grep '^DATABASE_URL=' .env | cut -d= -f2-) bun scripts/illustrate-one.ts [articleId]
// Không có articleId → lấy bài pending_gate2 đầu tiên.
import { illustrateArticle } from "../src/lib/agents/illustrator"
import { db } from "../src/lib/db"

async function main() {
  const argId = process.argv[2]
  let id = argId
  if (!id) {
    const a = await db.article.findFirst({ where: { status: "pending_gate2", lang: "en" }, orderBy: { updatedAt: "desc" } })
    if (!a) {
      console.log("Không có bài pending_gate2 — truyền articleId vào.")
      process.exit(1)
    }
    id = a.id
    console.log(`Chọn bài pending_gate2: ${a.slug}`)
  }
  const art = await db.article.findUnique({ where: { id } })
  console.log(`Minh hoạ bài: ${art?.slug} (tier ${art?.tier})`)
  const res = await illustrateArticle(id)
  console.log(JSON.stringify(res, null, 2))
}

main()
  .catch((e) => {
    console.error("LỖI:", e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
