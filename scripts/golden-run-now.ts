// K2 (04/12) — chạy tay golden eval NGAY: driver cho runGoldenEval() — cùng hàm
// mà pha CONSOLIDATE gọi hàng tuần. Dùng khi: đổi retrieval muốn đo ngay không
// đợi cuối tuần, hoặc muốn baseline mới giữa tuần.
// Chạy: env -u DATABASE_URL bun scripts/golden-run-now.ts
import { runGoldenEval } from "../src/lib/eval/golden"

const g = await runGoldenEval()
console.log("═══ GOLDEN RUN ═══")
console.log(`runId            ${g.runId}`)
console.log(`câu đã chấm      ${g.graded}/${g.total} (judge ${g.judge})`)
console.log(`relevance@6      v1 ${(g.v1.rel6 * 100).toFixed(1)}%  →  v2 ${(g.v2.rel6 * 100).toFixed(1)}%`)
console.log(`hit mode đầu     v1 ${(g.v1.firstHit * 100).toFixed(1)}% · v2 ${(g.v2.firstHit * 100).toFixed(1)}%`)
console.log(`grade-2 trong 6  v1 ${(g.v1.hit2in6 * 100).toFixed(1)}% · v2 ${(g.v2.hit2in6 * 100).toFixed(1)}%`)
console.log(`nguồn TQ         v1 ${g.v1.returned.toFixed(1)} · v2 ${g.v2.returned.toFixed(1)}`)
console.log(`RetrievalEval    +${g.rowsNew} dòng (kind=golden)`)
console.log(`thời gian        ${Math.round(g.durationMs / 1000)}s`)
console.log(`báo cáo          ${g.reportPath ?? "ghi MD không được — số liệu vẫn trong DB"}`)
