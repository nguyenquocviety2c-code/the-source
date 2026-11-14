// CHẤM ĐIỂM LẠI toàn bộ bài pending_gate2 (đã enrich) bằng hội đồng 3 reviewer
// độc lập chấm mù (R1 sự thực & trích dẫn · R2 chuyên gia khối · R3 giáo dung & nền tảng).
// editorialReview tự XOÁ điểm cũ và ghi bộ mới — thẻ Cổng 2 hiển thị điểm mới.
// Chạy: (unset DATABASE_URL; bun scripts/review-gate2-all.ts)
import { db } from "../src/lib/db"
import { editorialReview } from "../src/lib/agents/reviewers"

const arts = await db.article.findMany({
  where: { status: "pending_gate2" },
  select: { id: true, title: true, wordCount: true, tier: true },
  orderBy: { updatedAt: "asc" },
})
console.log(`Chấm điểm lại ${arts.length} bài pending_gate2 (mỗi bài 3 reviewer chấm mù)…\n`)

for (const a of arts) {
  console.log("═".repeat(72))
  console.log(`BÀI: ${a.title.slice(0, 80)}`)
  console.log(`     ${a.tier} · ${a.wordCount ?? "?"} từ · ${a.id}`)
  try {
    const r = await editorialReview(a.id)
    for (const rv of r.reviews) {
      const fatal = (rv.scores.fatal as string[] | undefined)?.length
        ? ` FATAL: ${(rv.scores.fatal as string[]).join("; ").slice(0, 160)}`
        : ""
      console.log(`  ${rv.reviewer}: ${rv.total}/10 ${rv.verdict ? "PASS" : "FAIL"}${fatal}`)
      console.log(`        ${rv.notes.replace(/\s+/g, " ").slice(0, 300)}`)
    }
    console.log(`  → TRUNG BÌNH ${r.avg}/10 — ${r.pass ? "ĐẠT ngưỡng ≥8" : "KHÔNG đạt (<8 hoặc có reviewer fail)"}`)
  } catch (e) {
    console.log(`  ✗ LỖI chấm: ${(e as Error).message}`)
  }
}
console.log("\nHoàn tất — điểm mới đã ghi vào thẻ Cổng 2.")
process.exit(0)
