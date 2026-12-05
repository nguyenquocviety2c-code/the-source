// THE SOURCE — TỰ ĐỘNG GÁN BÀI VÀO CHƯƠNG SÁCH (29/11/2026 · TB chỉ thị)
// "Sau khi bài viết được duyệt ở cổng 2, ngoài việc sẽ được đăng trên Blogger thì
// cũng sẽ tự động được thêm vào chương cần thiết của cuốn sách được chọn."
//
// Luồng: đề tài được TB gán vào cuốn sách tại Cổng 1 (nút Dự án, có thể chọn sẵn
// chương) → bài viết của đề tài ấy duyệt Cổng 2 xong, gọi helper này TRƯỚC pha
// publish: bài gốc EN được gán vào chương phù hợp của cuốn sách.
//
// Thứ tự quyết định chương:
//   1) bài đã nằm chương đúng sách → giữ nguyên (idempotent)
//   2) charter chọn sẵn chương (Project.chapterId — dialog Dự án Cổng 1) → dùng
//   3) agent tự chọn: GLM đọc tóm tắt + đầu bài, so với danh sách chương → 1 call
//   4) heuristic token overlap (suggestChapterScore — src/lib/books.ts)
//   5) rơi cùng hết: chương đầu tiên của sách (order asc) — vẫn là chỗ hợp lý để
//      TB dời lại sau; KHÔNG bao giờ để bài lọt khỏi sách đã được gán.
// Mọi lỗi LLM (kể cả quota) không được làm hỏng luồng duyệt — best-effort, hết
// đường LLM thì xuống heuristic.
import { db } from "@/lib/db"
import { llmJson } from "@/lib/agents/llm"
import { suggestChapterScore } from "@/lib/books"

export type ChapterAssignMode = "kept" | "charter" | "auto" | "heuristic" | "fallback"

export type ChapterAssignResult = {
  bookId: string
  bookTitle: string
  chapterId: string
  chapterTitle: string
  mode: ChapterAssignMode
}

// Nhãn tiếng Việt cho effect line + toast — mode nào TB cũng hiểu bài đã vào đâu
export function describeAssignMode(mode: ChapterAssignMode): string {
  switch (mode) {
    case "kept":
      return "đã ở chương này từ trước"
    case "charter":
      return "chương TB chọn sẵn tại Cổng 1"
    case "auto":
      return "agent chọn theo nội dung bài"
    case "heuristic":
      return "khớp từ khoá chủ đề"
    case "fallback":
      return "chương mở đầu (TB có thể dời)"
  }
}

// Xếp cuối chương: chapterOrder = max hiện có + 1 (giống API gán tay trong chương)
async function appendToChapter(articleId: string, chapterId: string) {
  const arts = await db.article.findMany({ where: { chapterId }, select: { chapterOrder: true } })
  const nextOrder = arts.reduce((m, x) => Math.max(m, x.chapterOrder ?? -1), -1) + 1
  await db.article.update({ where: { id: articleId }, data: { chapterId, chapterOrder: nextOrder } })
}

// Heuristic không tốn LLM: điểm khớp token giữa bài (tiêu đề + tóm tắt) và
// (tên + mô tả chương, các bài đã nằm trong chương) — lấy chương điểm cao nhất
function pickByHeuristic(
  chapters: { id: string; title: string; description: string | null; articles: { title: string }[] }[],
  articleText: string,
): string | null {
  let best: { id: string; score: number } | null = null
  for (const c of chapters) {
    const chapterText = `${c.title} ${c.description ?? ""}`
    const anchorText = c.articles.map((a) => a.title).join(" ")
    const score = suggestChapterScore(chapterText, anchorText, articleText)
    if (!best || score > best.score) best = { id: c.id, score }
  }
  return best?.id ?? null
}

/**
 * Gán bài vào chương phù hợp của cuốn sách mà đề tài bài thuộc về.
 * Trả null khi bài không thuộc sách nào / là bản dịch VI / đã từ chối —
 * không bao giờ ném lỗi lên caller trong luồng duyệt (best-effort).
 */
export async function assignArticleToBookChapter(articleId: string): Promise<ChapterAssignResult | null> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      project: {
        include: {
          book: {
            include: {
              chapters: {
                orderBy: [{ order: "asc" }, { createdAt: "asc" }],
                include: { articles: { select: { title: true } } },
              },
            },
          },
        },
      },
    },
  })
  if (!article) return null
  if (article.parentArticleId) return null // chỉ bài gốc EN — bản dịch mở qua trình đọc
  if (article.status === "rejected") return null
  const project = article.project
  const book = project?.book
  if (!project?.bookId || !book) return null // đề tài thường — không thuộc sách
  const chapters = book.chapters
  if (chapters.length === 0) return null // sách chưa có chương — TB tạo chương rồi gán tay

  // 1) bài đã nằm chương đúng sách → giữ nguyên (idempotent)
  if (article.chapterId) {
    const kept = chapters.find((c) => c.id === article.chapterId)
    if (kept) return { bookId: book.id, bookTitle: book.title, chapterId: kept.id, chapterTitle: kept.title, mode: "kept" }
  }

  // 2) charter chọn sẵn chương tại Cổng 1 (dialog Dự án)
  if (project.chapterId) {
    const chosen = chapters.find((c) => c.id === project.chapterId)
    if (chosen) {
      await appendToChapter(article.id, chosen.id)
      return { bookId: book.id, bookTitle: book.title, chapterId: chosen.id, chapterTitle: chosen.title, mode: "charter" }
    }
  }

  const articleText = `${article.title}\n${article.summary ?? ""}\n${(article.contentMd ?? "").slice(0, 2400)}`

  // 3) agent tự chọn — 1 call LLM, kèm trần budget của charter (charge đúng đề tài)
  try {
    const chapterList = chapters
      .map((c, i) => `${i + 1}. ${c.title}${c.description ? ` — ${c.description}` : ""}`)
      .join("\n")
    const res = await llmJson<{ chapter?: number }>({
      projectId: project.id,
      maxTokens: 200,
      messages: [
        {
          role: "system",
          content:
            "Bạn là biên tập sách công nghệ. Nhiệm vụ: chọn CHƯƠNG phù hợp nhất cho bài viết. Chỉ chọn trong danh sách, không đặt tên chương mới.",
        },
        {
          role: "user",
          content: `Danh sách chương của sách "${book.title}":\n${chapterList}\n\nBài viết cần phân chương:\nTiêu đề: ${article.title}\nTóm tắt: ${article.summary ?? "(không có)"}\nĐoạn đầu: ${(article.contentMd ?? "").slice(0, 1600)}\n\nTrả JSON: {"chapter": <số thứ tự chương trong danh sách>}`,
        },
      ],
    })
    const idx = Number(res.chapter)
    if (Number.isInteger(idx) && idx >= 1 && idx <= chapters.length) {
      const chosen = chapters[idx - 1]
      await appendToChapter(article.id, chosen.id)
      return { bookId: book.id, bookTitle: book.title, chapterId: chosen.id, chapterTitle: chosen.title, mode: "auto" }
    }
  } catch {
    // LLM lỗi (quota/nghẽn/budget) — đi xuống heuristic, KHÔNG chặn luồng duyệt
  }

  // 4) heuristic token overlap
  const heurId = pickByHeuristic(chapters, articleText)
  if (heurId) {
    const chosen = chapters.find((c) => c.id === heurId)!
    await appendToChapter(article.id, chosen.id)
    return { bookId: book.id, bookTitle: book.title, chapterId: chosen.id, chapterTitle: chosen.title, mode: "heuristic" }
  }

  // 5) cùng hết — chương đầu tiên của sách (order asc)
  const first = chapters[0]
  await appendToChapter(article.id, first.id)
  return { bookId: book.id, bookTitle: book.title, chapterId: first.id, chapterTitle: first.title, mode: "fallback" }
}
