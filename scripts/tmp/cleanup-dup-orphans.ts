// DỌN 7 BÀI a2 TRÙNG MỒ CÔI (06/12/2026 · cùng hiện tượng lô 10 bài 05/12):
// bài thứ hai của đề tài ĐÃ CÓ bài hoàn tất, không câu hỏi/góc TB đặt → nếu để
// sẽ bị revision-rewrite viết lại rồi trồi lên Cổng 2 trùng bài đã đăng
// (chống lặp — FIX 06/12 chỉ chặn viết MỚI; 7 bài này tồn từ trước đó).
// Tiền lệ: scripts/tmp/reject-dup-batch-0612.ts + scripts/delete-queue-leftovers.ts.
//
// An toàn — CHỈ xóa bài thoả MỌI điều kiện:
//   · status ∈ {revision, citation_checked}, bài EN gốc, chưa vào chương
//   · đề tài CÓ bài hoàn tất (pending_gate2/approved/scheduled/published)
//   · TB KHÔNG đặt câu hỏi/góc khai thác (article.settings & project.settings rỗng)
//   · bài nằm trong đề tài thuộc sách (phạm vi hôm nay)
// → xóa bài + bản VI con + GateDecision cổng 2 + MediaAsset + ảnh local.
import { db } from "../../src/lib/db"
import { existsSync, rmSync } from "node:fs"
import { join } from "node:path"

function tbSetQuestions(settings: unknown): boolean {
  const s = (settings ?? {}) as Record<string, unknown>
  const q = Array.isArray(s.questions) ? (s.questions as unknown[]) : []
  const a = Array.isArray(s.angles) ? (s.angles as unknown[]) : []
  return q.length > 0 || a.length > 0
}

async function main() {
  const book = await db.book.findFirst({ where: { slug: "ban-do-cac-he-thong-rag-hien-dai" } })
  if (!book) return

  const orphans = await db.article.findMany({
    where: {
      status: { in: ["revision", "citation_checked"] },
      lang: "en",
      parentArticleId: null,
      chapterId: null,
      project: { bookId: book.id },
    },
    orderBy: { createdAt: "asc" },
  })
  console.log(`Bài mồ côi revision/citation_checked thuộc đề tài sách: ${orphans.length}\n`)

  for (const a of orphans) {
    const project = a.projectId ? await db.project.findUnique({ where: { id: a.projectId } }) : null
    const siblings = await db.article.findMany({
      where: { projectId: a.projectId, lang: "en", parentArticleId: null, status: { in: ["pending_gate2", "approved", "scheduled", "published"] } },
      select: { title: true, status: true },
    })
    const tbConfigured = tbSetQuestions(a.settings) || tbSetQuestions(project?.settings)
    const reason =
      siblings.length === 0
        ? "GIỮ — đề tài chưa có bài hoàn tất (đây là bài duy nhất đang sửa, không phải bản trùng)"
        : tbConfigured
          ? "GIỮ — TB đã đặt câu hỏi/góc khai thác trong Cài đặt (viết lại hợp lệ)"
          : `XÓA — đề tài đã có ${siblings.length} bài hoàn tất (${siblings.map((s) => s.status).join(",")}), không cấu hình TB → a2 trùng`
    console.log(`[${reason.startsWith("XÓA") ? "XÓA" : "GIỮ"}] [${a.status}] ${a.title}`)
    console.log(`   └ ${reason}${siblings.length > 0 ? ` · bài đã có: ${siblings.map((s) => s.title.slice(0, 60)).join(" ; ")}` : ""}`)
    if (!reason.startsWith("XÓA")) continue

    const kids = await db.article.findMany({ where: { parentArticleId: a.id }, select: { id: true, lang: true } })
    if (kids.length > 0) await db.article.deleteMany({ where: { parentArticleId: a.id } })
    const g = await db.gateDecision.deleteMany({ where: { gate: 2, entityId: a.id } })
    const m = await db.mediaAsset.deleteMany({ where: { r2Key: { startsWith: `articles/${a.id}/` } } })
    await db.article.delete({ where: { id: a.id } })
    const imgDir = join(process.cwd(), "public", "images", "articles", a.slug)
    if (existsSync(imgDir)) rmSync(imgDir, { recursive: true, force: true })
    console.log(`   ✓ hủy xong (gate rows ${g.count} · media ${m.count} · VI ${kids.length})`)
  }

  const left = await db.article.findMany({
    where: { project: { bookId: book.id }, lang: "en", parentArticleId: null, chapterId: null },
    select: { title: true, status: true },
    orderBy: { status: "asc" },
  })
  console.log(`\nBài thuộc đề tài sách vẫn chưa vào chương: ${left.length}`)
  for (const l of left) console.log(`  · [${l.status}] ${l.title.slice(0, 80)}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
