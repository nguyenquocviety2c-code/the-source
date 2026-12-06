// Trích đoạn thực tế bài EN trong sách để TB/agent tự thẩm định chất lượng văn xuôi
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const arts = await db.article.findMany({
    where: { chapterId: { not: null }, lang: "en", status: "published" },
    include: { reviews: true, sources: true },
    orderBy: { wordCount: "desc" },
    take: 40,
  })
  // chọn 3: 1 bài điểm cao nhất, 1 bài điểm thấp nhất, 1 giữa
  const withScore = arts.map((a) => ({ a, s: Math.max(...a.reviews.map((r) => r.total)) }))
  withScore.sort((x, y) => y.s - x.s)
  const picks = [withScore[0], withScore[Math.floor(withScore.length / 2)], withScore[withScore.length - 1]]
  for (const { a, s } of picks) {
    console.log(`\n=== [${s.toFixed(2)}/10] ${a.title} — ${a.wordCount} từ · ${a.sources.length} trích dẫn ===`)
    const md = a.contentMd ?? ""
    // đoạn mở đầu ~1200 ký tự sau tiêu đề/metadata
    const body = md.replace(/^---[\s\S]*?---\n/, "")
    console.log(body.slice(0, 1500))
    console.log("  [...] cắt tại đây [...]")
    // đoạn giữa
    console.log("  [GIỮA BÀI] " + body.slice(Math.floor(body.length * 0.5), Math.floor(body.length * 0.5) + 900))
  }
}

main().finally(() => db.$disconnect())
