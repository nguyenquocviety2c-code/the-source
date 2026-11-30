// GET /api/books — GIÁ SÁCH (28/11/2026 · TB chỉ thị): module Dự án giờ là tập hợp
// các DỰ ÁN SÁCH (dự án có kế hoạch chuyển thành sách). Bài/đề tài thông thường
// KHÔNG nằm ở đây (chúng nằm ở Hàng chờ duyệt + Thư viện).
// 29/11/2026 — v2 THEO CHƯƠNG THỰC SỰ: mỗi sách chia thành các chương chủ đề
// (Chapter); bài phù hợp chương nào được gán thẳng vào chương đó
// (Article.chapterId), một chương gom NHIỀU bài. Thống kê tổng từ + quy đổi
// trang sách (@300 từ/trang) trả kèm để TB theo dõi tích luỹ trước khi biên tập.
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { WORDS_PER_PAGE, type BookCard, type BookChapter, type BookChapterArticle, type BooksResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const books = await db.book.findMany({
      where: { status: { not: "archived" } },
      orderBy: { createdAt: "asc" },
      include: {
        chapters: {
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          include: {
            articles: {
              where: { parentArticleId: null }, // chỉ bài EN gốc — bản VI mở qua trình đọc
              include: { reviews: { select: { total: true } } },
            },
          },
        },
      },
    })
    const out: BookCard[] = []
    for (const b of books) {
      const chapters: BookChapter[] = b.chapters.map((c) => {
        const arts = [...c.articles].sort(
          (x, y) => (x.chapterOrder ?? 999) - (y.chapterOrder ?? 999) || x.createdAt.getTime() - y.createdAt.getTime(),
        )
        const mapped: BookChapterArticle[] = arts.map((a) => {
          const avg = a.reviews.length
            ? Math.round((a.reviews.reduce((s, r) => s + r.total, 0) / a.reviews.length) * 100) / 100
            : null
          // 29/11 — VI-REVIEWER đã bỏ (chỉ thị TB): "VI sẵn sàng" = đã có bản dịch
          // (contentVi) — dịch xong là dùng, TB trực tiếp biên tập qua vi-edit.
          const viReady = !!(a.contentVi && a.titleVi)
          return {
            id: a.id,
            slug: a.slug,
            title: a.title,
            status: a.status,
            tier: a.tier,
            lang: a.lang,
            wordCount: a.wordCount,
            avgScore: avg,
            viReady,
            createdAt: a.createdAt.toISOString(),
            chapterOrder: a.chapterOrder,
          }
        })
        return { id: c.id, title: c.title, description: c.description, order: c.order, articles: mapped }
      })
      const all = chapters.flatMap((c) => c.articles)
      const counted = all.filter((a) => a.status !== "rejected")
      const published = counted.filter((a) => ["published", "scheduled"].includes(a.status))
      const totalWords = counted.reduce((s, a) => s + (a.wordCount ?? 0), 0)
      const totalWordsPublished = published.reduce((s, a) => s + (a.wordCount ?? 0), 0)
      out.push({
        id: b.id,
        slug: b.slug,
        title: b.title,
        subtitle: b.subtitle,
        description: b.description,
        domain: b.domain,
        coverImage: b.coverImage,
        status: b.status,
        createdAt: b.createdAt.toISOString(),
        chapterCount: chapters.length,
        articleCount: counted.length,
        publishedCount: published.length,
        totalWords,
        estimatedPages: Math.round(totalWords / WORDS_PER_PAGE),
        totalWordsPublished,
        chapters,
      })
    }
    const payload: BooksResponse = { books: out }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
