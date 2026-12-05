// Liệt kê bài đang kẹt ở draft/citation_checked/board_review (hợp lọc của pha review)
import { db } from "../../src/lib/db"

const stuck = await db.article.findMany({
  where: { status: { in: ["draft", "citation_checked", "board_review"] }, parentArticleId: null },
  select: { id: true, slug: true, status: true, title: true, wordCount: true, createdAt: true, project: { select: { code: true } } },
})
for (const a of stuck) console.log(`[${a.project?.code ?? "?"}] ${a.status.padEnd(17)} · ${a.wordCount ?? "?"} từ · ${a.createdAt.toISOString().slice(0, 16)} — ${a.title.slice(0, 70)}`)
if (!stuck.length) console.log("(không có bài kẹt)")
await db.$disconnect()
