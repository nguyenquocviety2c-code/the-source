// BACKFILL PHÂN LOẠI LĨNH VỰC CỤ THỂ cho module Ý tưởng (chạy 1 lần, idempotent).
// 22/11/2026 — cột Idea.field mới thêm (default "other"): chạy heuristic phân loại
// trong src/lib/idea-field.ts trên TOÀN BỘ ý tưởng hiện có. Ý tưởng TB từng đổi
// tay (field khác "other" do người đặt) sẽ KHÔNG bị đè — script chỉ ghi đè "other".
// Chạy: unset DATABASE_URL && bun run --env-file=.env scripts/ts-idea-field-backfill.ts
import { db } from "../src/lib/db"
import { classifyIdeaField, IDEA_FIELD_LABELS, type IdeaField } from "../src/lib/idea-field"

async function main() {
  const ideas = await db.idea.findMany({
    select: { id: true, question: true, context: true, tags: true, field: true },
  })
  console.log(`Tổng số ý tưởng: ${ideas.length}`)
  const before: Record<string, number> = {}
  const after: Record<string, number> = {}
  let updated = 0
  for (const i of ideas) {
    before[i.field] = (before[i.field] ?? 0) + 1
    // chỉ phân loại lại ý chưa có nhãn hợp lệ ("other" mặc định) — tôn trọng nhãn tay
    const hasManual = i.field !== "other"
    const next: IdeaField = hasManual
      ? (i.field as IdeaField)
      : classifyIdeaField({ question: i.question, context: i.context, tags: Array.isArray(i.tags) ? (i.tags as string[]) : [] })
    after[next] = (after[next] ?? 0) + 1
    if (!hasManual || next !== i.field) {
      if (next !== i.field) {
        await db.idea.update({ where: { id: i.id }, data: { field: next } })
        updated++
      }
    }
  }
  console.log(`Đã cập nhật: ${updated}/${ideas.length}`)
  console.log("Phân bố sau backfill:")
  for (const [k, v] of Object.entries(after).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${IDEA_FIELD_LABELS[k as IdeaField] ?? k}: ${v}`)
  }
}

main()
  .catch((e) => {
    console.error("BACKFILL THẤT BẠI:", e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
