// GET /api/books — GIÁ SÁCH (28/11/2026 · TB chỉ thị): module Dự án giờ là tập hợp
// các DỰ ÁN SÁCH (dự án có kế hoạch chuyển thành sách). Mỗi Book gom nhiều charter
// (Project) — mỗi charter sản xuất 1 chương (bài viết EN gốc). Bấm sách → xem các
// chương đã tổng hợp để dựng cuốn sách. Bài/đề tài thông thường KHÔNG nằm ở đây
// (chúng nằm ở Hàng chờ duyệt + Thư viện).
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import type { BookCard, BookChapter, BookChapterArticle, BooksResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

// Bài "tốt nhất" của mỗi chương: đã xuất bản > chờ duyệt > đang viết > từ chối
const STATUS_RANK: Record<string, number> = {
  published: 0,
  scheduled: 1,
  approved: 2,
  pending_gate2: 3,
  board_review: 4,
  citation_checked: 5,
  draft: 6,
  revision: 7,
  rejected: 8,
}

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const books = await db.book.findMany({ orderBy: { createdAt: "asc" } })
    const out: BookCard[] = []
    for (const b of books) {
      if (b.status === "archived") continue
      const projects = await db.project.findMany({
        where: { bookId: b.id },
        orderBy: [{ chapterOrder: "asc" }, { code: "asc" }],
      })
      const chapters: BookChapter[] = []
      for (const p of projects) {
        // chỉ bài EN gốc — bản dịch VI là bài con, mở qua nút trong trình đọc
        const arts = await db.article.findMany({
          where: { projectId: p.id, parentArticleId: null },
          include: { reviews: { select: { total: true } } },
          orderBy: { createdAt: "desc" },
        })
        const ranked = [...arts].sort(
          (x, y) => (STATUS_RANK[x.status] ?? 9) - (STATUS_RANK[y.status] ?? 9) || y.createdAt.getTime() - x.createdAt.getTime(),
        )
        const best = ranked[0] ?? null
        let article: BookChapterArticle | null = null
        if (best) {
          const avg = best.reviews.length
            ? Math.round((best.reviews.reduce((s, r) => s + r.total, 0) / best.reviews.length) * 100) / 100
            : null
          const viReady =
            !!best.viReviewedAt || !!(best.settings as { viEditedByTb?: boolean } | null)?.viEditedByTb
          article = {
            id: best.id,
            slug: best.slug,
            title: best.title,
            status: best.status,
            tier: best.tier,
            lang: best.lang,
            wordCount: best.wordCount,
            avgScore: avg,
            viReady,
            createdAt: best.createdAt.toISOString(),
          }
        }
        chapters.push({
          projectId: p.id,
          code: p.code,
          title: p.title,
          charterStatus: p.status,
          approvedAt: p.approvedAt?.toISOString() ?? null,
          article,
          extraVersions: Math.max(0, arts.length - 1),
        })
      }
      const writtenCount = chapters.filter((c) => c.article && c.article.status !== "rejected").length
      const publishedCount = chapters.filter(
        (c) => c.article && ["published", "scheduled"].includes(c.article.status),
      ).length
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
        writtenCount,
        publishedCount,
        chapters,
      })
    }
    const payload: BooksResponse = { books: out }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
