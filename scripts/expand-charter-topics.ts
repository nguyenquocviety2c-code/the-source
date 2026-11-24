// THE SOURCE — BỔ SUNG TRUY VẤN THEO ĐỀ TÀI TB VỪA DUYỆT (23/11/2026)
// Chạy: (unset DATABASE_URL; bun scripts/expand-charter-topics.ts)
//
// Bối cảnh: 2 charter TB duyệt sáng 23/11 (CSS-2026-11-3, HEALTH-2026-11) rơi vào
// chủ đề kho CHƯA PHỦ (0 nguồn Rescorla-Wagner / temporal difference / operant
// conditioning; 0 nguồn digital phenotyping / smartphone sensing) → chuỗi research
// đầu chỉ retrieval được nguồn ML-xã-hội học chung chung → R1 gác bài vì trích
// dẫn không liên quan (đúng luật). Script này bổ sung truy vấn Europe PMC cho
// đúng chủ đề để lượt research kế tiếp (revision-rewrite) có nguồn thật.
// Idempotent theo (domain, query) — chạy lại không nhân bản.
import { db } from "../src/lib/db"
import { uuidv4 } from "../src/lib/ids"

const NEW_QUERIES: { domain: string; source: string; query: string }[] = [
  // ── CSS-2026-11-3 · Học củng cố vs học tăng cường (tâm lý học / thần kinh học tính toán) ──
  { domain: "social", source: "eupmc", query: "Rescorla-Wagner model associative learning" },
  { domain: "social", source: "eupmc", query: "temporal difference learning prediction error" },
  { domain: "social", source: "eupmc", query: "operant conditioning reinforcement schedule" },
  { domain: "social", source: "eupmc", query: "dopamine reward prediction error signaling" },
  // ── HEALTH-2026-11 · Digital phenotyping (tâm thần điện toán / cảm biến thụ động) ──
  { domain: "life", source: "eupmc", query: "digital phenotyping mental health smartphone" },
  { domain: "life", source: "eupmc", query: "passive sensing depression detection longitudinal" },
  { domain: "life", source: "eupmc", query: "ecological momentary assessment mobile mood prediction" },
]

async function main() {
  let added = 0
  for (const nq of NEW_QUERIES) {
    const exists = await db.ingestionQuery.findFirst({ where: { domain: nq.domain, query: nq.query } })
    if (exists) {
      console.log(`= [${nq.domain}] đã có: ${nq.query}`)
      continue
    }
    await db.ingestionQuery.create({
      data: { id: uuidv4(), domain: nq.domain, source: nq.source, query: nq.query, enabled: true },
    })
    added++
    console.log(`+ [${nq.domain}/${nq.source}] ${nq.query}`)
  }
  console.log(`✓ Thêm ${added}/${NEW_QUERIES.length} truy vấn mới`)
  const byDomain = await db.ingestionQuery.groupBy({ by: ["domain"], _count: true, where: { enabled: true } })
  for (const g of byDomain.sort((a, b) => a.domain.localeCompare(b.domain))) {
    console.log(`  ${g.domain}: ${g._count} query đang bật`)
  }
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
