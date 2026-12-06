// THE SOURCE — Hủy lô 10 bài TRÙNG trong Cổng 2 (TB chỉ thị sáng 06/12/2026):
// "chỉ giữ lại 2 bài RAGS-07/RAGS-11, 10 bài còn lại hủy hết" — 10 bài là bản a2
// viết lại từ chính researchQuestion cũ của đề tài ĐÃ CÓ bài đăng (trùng nội dung
// không hướng mới — xem điều tra 06/12). Tiền lệ: scripts/delete-queue-leftovers.ts
// (lô trùng 15/11 cùng tình huống).
//
// An toàn:
//  · CHỈ xóa bài match status=pending_gate2 (chưa đăng) KHÔNG thuộc 2 bài giữ lại.
//  · Xóa kèm: GateDecision (gate 2), bản dịch VI con (translations), MediaAsset
//    R2 theo r2Key, thư mục ảnh cover local. Review/ArticleSource/
//    PublishSchedule/ArticleMetric cascade theo schema.
//  · KHÔNG đụng project status — code mới (FIX 06/12) đã chặn pha research viết
//    bài mới cho đề tài đã có bài hoàn tất khi TB chưa đặt câu hỏi/góc mới.
//  · Idea articleId → SetNull (schema) — câu hỏi mở vẫn ở module Ý tưởng.
import { db } from "../../src/lib/db"
import { existsSync, rmSync } from "node:fs"
import { join } from "node:path"

// 2 bài GIỮ LẠI (theo TB): RAGS-07 + RAGS-11
const KEEP_SLUGS = new Set([
  "the-optimal-sequence-for-addressing-retrieval-failures-in-rag-systems", // RAGS-07
  "chunk-based-vs-source-level-retrieval-in-long-document-processing-performance-im", // RAGS-11
])

async function main() {
  console.log("── HỦY LÔ 10 BÀI TRÙNG CỔNG 2 (chỉ thị TB 06/12) ──\n")

  // 0) Job đang chạy dính bài (autoVi translate…) — cảnh báo, không chặn
  const running = await db.job.findMany({ where: { status: "running" }, select: { id: true, jobType: true, createdAt: true } })
  if (running.length > 0) console.log("Job running:", JSON.stringify(running), "\n")

  const pending = await db.article.findMany({
    where: { status: "pending_gate2", lang: "en", parentArticleId: null },
    orderBy: { createdAt: "asc" },
  })
  console.log(`Bài pending_gate2: ${pending.length}`)
  const toDelete = pending.filter((a) => !KEEP_SLUGS.has(a.slug))
  const keep = pending.filter((a) => KEEP_SLUGS.has(a.slug))
  console.log(`Giữ lại: ${keep.map((a) => a.title).join(" | ")}`)
  console.log(`Hủy: ${toDelete.length} bài\n`)

  for (const a of toDelete) {
    const safe = a.status === "pending_gate2" // chốt an toàn lần cuối
    if (!safe) {
      console.log(`✗ BỎ QUA "${a.title}" — status=${a.status} (không phải pending_gate2)`)
      continue
    }
    // bản dịch VI con (translations) — xóa trước tránh mồ côi
    const kids = await db.article.findMany({ where: { parentArticleId: a.id }, select: { id: true, lang: true } })
    if (kids.length > 0) {
      await db.article.deleteMany({ where: { parentArticleId: a.id } })
      console.log(`  - xóa ${kids.length} bản dịch VI con`)
    }
    // GateDecision cổng 2 của bài
    const g = await db.gateDecision.deleteMany({ where: { gate: 2, entityId: a.id } })
    // MediaAsset R2 gắn bài (r2Key articles/{id}/…)
    const m = await db.mediaAsset.deleteMany({ where: { r2Key: { startsWith: `articles/${a.id}/` } } })
    // Article — cascade ArticleSource/Review/PublishSchedule/ArticleMetric
    await db.article.delete({ where: { id: a.id } })
    // thư mục ảnh cover local
    const imgDir = join(process.cwd(), "public", "images", "articles", a.slug)
    if (existsSync(imgDir)) {
      rmSync(imgDir, { recursive: true, force: true })
      console.log(`  - xóa ảnh local: public/images/articles/${a.slug}/`)
    }
    console.log(`✓ HỦY "${a.title}" (gate rows: ${g.count} · media: ${m.count})`)
  }

  const left = await db.article.findMany({ where: { status: "pending_gate2", lang: "en", parentArticleId: null }, orderBy: { createdAt: "asc" } })
  console.log(`\nCòn lại ở Cổng 2: ${left.length} bài`)
  for (const a of left) console.log(`  - ${a.title}`)
  process.exit(0)
}

main()
