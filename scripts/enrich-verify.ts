// ENRICHER — VERIFY (BB 29): fact-check cơ khí + hội đồng chấm mù chấm LẠI bản enrich
// (điểm cũ bị thay — thẻ Cổng 2 hiển thị đúng bản đang duyệt). Chạy: bun scripts/enrich-verify.ts
import { factCheckArticle } from "../src/lib/agents/factcheck"
import { editorialReview } from "../src/lib/agents/reviewers"
import { db } from "../src/lib/db"

const ARTICLE_ID = "9eef3915-46a1-4eb7-8f42-31b9be00d970"

const cur = await db.article.findUnique({ where: { id: ARTICLE_ID }, select: { status: true } })
if (cur?.status !== "pending_gate2") {
  console.error(`Bài đã rời Cổng 2 (status=${cur?.status}) — dừng.`)
  process.exit(1)
}

console.log("─ fact-check cơ khí (DOI sống + rút hồi + claim↔nguồn cosine)…")
const fc = await factCheckArticle(ARTICLE_ID)
for (const c of fc.checks) {
  const icon = c.status === "pass" ? "✓" : c.status === "warn" ? "!" : "✗"
  console.log(`  ${icon} [${c.citationNo}] ${c.sourceTitle.slice(0, 60)} | doi:${c.doiAlive} | cosine ${c.support} → ${c.status}${c.note ? ` (${c.note})` : ""}`)
}
console.log(`  → ${fc.failed} lỗi / ${fc.warned} cảnh báo / ${fc.checks.length} trích dẫn\n`)

console.log("─ hội đồng chấm mù lại (R1 sự thực · R2 chiều sâu · R3 văn phong)…")
const rv = await editorialReview(ARTICLE_ID)
for (const r of rv.reviews) {
  console.log(`  ${r.reviewer}: ${r.total}/10 ${r.verdict ? "PASS" : "FAIL"} — ${r.notes.slice(0, 220)}`)
}
console.log(`\n→ TRUNG BÌNH ${rv.avg}/10 — ${rv.pass ? "ĐẠT (≥8)" : "KHÔNG đạt"} — thẻ Cổng 2 đã cập nhật điểm mới.`)
process.exit(0)
