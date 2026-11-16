// SEED MODULE Ý TƯỞNG — trích câu hỏi mở từ phụ lục các bài ĐÃ XUẤT BẢN (một lần,
// idempotent). Bài mới từ nay pipeline tự trích bằng LLM (agents/ideas.ts).
// Chạy: bun run --env-file=.env scripts/seed-ideas.ts
import { db } from "../src/lib/db"
import { insertIdeas, parseOpenQuestionsFromMd } from "../src/lib/agents/ideas"

async function main() {
  const articles = await db.article.findMany({
    where: { lang: "en", parentArticleId: null, status: "published", contentMd: { not: null } },
    select: {
      id: true,
      title: true,
      contentMd: true,
      projectId: true,
      project: { select: { domain: true, code: true } },
    },
  })
  let total = 0
  for (const a of articles) {
    const md = a.contentMd ?? ""
    const questions = parseOpenQuestionsFromMd(md)
    console.log(`[${a.project?.code ?? "?"}] ${a.title.slice(0, 60)} — parse được ${questions.length} câu hỏi mở`)
    if (questions.length === 0) {
      console.log("   ⚠ không tìm thấy mục câu hỏi mở (heading biến thể?) — bỏ qua")
      continue
    }
    const created = await insertIdeas(
      questions.map((q) => ({
        question: q,
        context: `Trích từ phụ lục bài đã đăng: "${a.title.slice(0, 120)}"`,
        tags: [],
        domain: a.project?.domain ?? "formal",
        origin: "article",
        articleId: a.id,
        projectId: a.projectId,
      })),
    )
    total += created
    console.log(`   → thêm ${created} ý tưởng mới (trùng đã bỏ)`)
  }
  console.log(`\nXONG: ${total} ý tưởng từ ${articles.length} bài EN đã đăng`)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
