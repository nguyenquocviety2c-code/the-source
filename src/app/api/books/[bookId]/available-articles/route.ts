// GET /api/books/[bookId]/available-articles?chapterId= — danh sách bài gốc EN
// CHƯA nằm trong chương nào (bỏ bài từ chối) để TB gán thẳng vào chương phù hợp.
// Có chapterId → tính điểm gợi ý khớp chủ đề (token overlap với tên/mô tả chương
// + tiêu đề các bài đã nằm trong chương) và sắp giảm dần — TB vẫn quyết định cuối.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { suggestChapterScore } from "@/lib/books"
import type { BookArticleCandidate } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const chapterId = new URL(req.url).searchParams.get("chapterId") ?? undefined
  try {
    const book = await db.book.findUnique({ where: { id: bookId } })
    if (!book) return Response.json({ error: "Không tìm thấy sách" }, { status: 404 })

    let chapterText = ""
    let anchorText = ""
    if (chapterId) {
      const ch = await db.chapter.findUnique({
        where: { id: chapterId },
        include: { articles: { select: { title: true } } },
      })
      if (ch && ch.bookId === bookId) {
        chapterText = `${ch.title} ${ch.description ?? ""}`
        anchorText = ch.articles.map((a) => a.title).join(" ")
      }
    }

    const arts = await db.article.findMany({
      where: { parentArticleId: null, chapterId: null, status: { not: "rejected" } },
      include: { project: { select: { code: true } }, reviews: { select: { total: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    })
    const candidates: BookArticleCandidate[] = arts.map((a) => {
      const suggestScore = chapterId
        ? suggestChapterScore(chapterText, anchorText, `${a.title} ${a.summary ?? ""}`)
        : 0
      return {
        id: a.id,
        slug: a.slug,
        title: a.title,
        status: a.status,
        wordCount: a.wordCount,
        projectCode: a.project?.code ?? null,
        summary: a.summary,
        suggestScore,
      }
    })
    if (chapterId) {
      candidates.sort((x, y) => y.suggestScore - x.suggestScore || x.title.localeCompare(y.title))
    }
    return Response.json({ candidates })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
