// GEN GOLDEN DATA (K2 · 04/12) — sinh src/lib/eval/golden-data.ts từ
// docs/golden/golden-set.json + qrels.json. Chạy lại khi golden set/qrels cập nhật:
//   env -u DATABASE_URL bun scripts/gen-golden-data.ts
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const DIR = join(process.cwd(), "docs", "golden")
const golden = JSON.parse(readFileSync(join(DIR, "golden-set.json"), "utf-8"))
const qrels = JSON.parse(readFileSync(join(DIR, "qrels.json"), "utf-8"))

const graded = golden.questions
  .filter((q: { id: string }) => qrels.grades[q.id] && Object.keys(qrels.grades[q.id]).length > 0)
  .map((q: Record<string, unknown>) => ({ ...q, grades: qrels.grades[q.id as string] }))

const out = `// GOLDEN DATA (K2 · 04/12) — SINH TỰ ĐỘNG từ docs/golden/golden-set.json +
// docs/golden/qrels.json (scripts/gen-golden-data.ts) — bundling trực tiếp để chạy
// được trong standalone build (đọc file runtime không tin cậy theo cwd).
// Đừng sửa tay — chạy lại generator khi golden set thay đổi.
// Nguồn: ${graded.length}/${golden.questions.length} câu đã có qrels · judge ${qrels.judgeVersion}
// · snapshot ${golden.snapshot.sourceCount} nguồn lúc soạn.
export type GoldenQuestion = {
  id: string
  domain: string
  q: string
  type: string
  origin: string
  grades: Record<string, number>
}

export const GOLDEN_JUDGE = ${JSON.stringify(qrels.judgeVersion)}
export const GOLDEN_SNAPSHOT_SOURCES = ${golden.snapshot.sourceCount}
export const GOLDEN_QUESTIONS: GoldenQuestion[] = ${JSON.stringify(graded)}
`

writeFileSync(join(process.cwd(), "src", "lib", "eval", "golden-data.ts"), out)
console.log(`đã sinh src/lib/eval/golden-data.ts — ${graded.length} câu đã chấm`)
