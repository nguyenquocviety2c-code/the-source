// THE SOURCE — MỞ RỘNG NGUỒN 11/2026: phủ đủ 4 lĩnh vực (BB 19 mở rộng)
// Chạy: bun scripts/expand-sources.ts
//  - Đặt lại provider các query cũ về "auto" (định tuyến theo lĩnh vực: OpenAlex → S2/EuropePMC → Crossref)
//  - Thêm 12 query mới: life 4 (Europe PMC — trước đây TRỐNG), formal/ML 3 (S2) + 1 (HF daily),
//    social 2 (S2), applied 2 (S2) — idempotent theo (domain, query)
import { db } from "../src/lib/db"
import { uuidv4 } from "../src/lib/ids"

const NEW_QUERIES: { domain: string; source: string; query: string }[] = [
  // ── KHOA HỌC SỰ SỐNG (life) — Europe PMC: journal + preprint bioRxiv/medRxiv ──
  { domain: "life", source: "eupmc", query: "machine learning single cell RNA sequencing analysis" },
  { domain: "life", source: "eupmc", query: "deep learning protein structure prediction drug discovery" },
  { domain: "life", source: "eupmc", query: "machine learning medical imaging diagnosis" },
  { domain: "life", source: "eupmc", query: "large language models biomedical text mining" },
  // ── ML / KHOA HỌC HÌNH THỨC (formal) — S2 + HF daily papers ──
  { domain: "formal", source: "s2", query: "large language model agents reasoning planning" },
  { domain: "formal", source: "s2", query: "retrieval augmented generation knowledge graphs" },
  { domain: "formal", source: "s2", query: "scaling laws foundation models evaluation" },
  { domain: "formal", source: "hf", query: "__daily__" }, // HF Papers trending mỗi ngày
  // ── KHOA HỌC XÃ HỘI (social) — S2 ──
  { domain: "social", source: "s2", query: "AI governance regulation policy compliance" },
  { domain: "social", source: "s2", query: "misinformation detection social media NLP" },
  // ── KHOA HỌC ỨNG DỤNG (applied) — S2 ──
  { domain: "applied", source: "s2", query: "machine learning materials science discovery" },
  { domain: "applied", source: "s2", query: "AI climate modeling energy optimization" },
]

async function main() {
  // 1) các query cũ (source bị ghi đè 'crossref' bởi logic cũ) → 'auto' để định tuyến theo lĩnh vực
  const all = await db.ingestionQuery.findMany()
  let reset = 0
  for (const q of all) {
    if (q.source === "crossref" || q.source === "openalex") {
      await db.ingestionQuery.update({ where: { id: q.id }, data: { source: "auto" } })
      reset++
    }
  }
  console.log(`⟲ ${reset}/${all.length} query cũ → provider 'auto' (định tuyến theo lĩnh vực)`)

  // 2) thêm query mới — bỏ qua nếu (domain, query) đã tồn tại
  let added = 0
  for (const nq of NEW_QUERIES) {
    const exists = await db.ingestionQuery.findFirst({ where: { domain: nq.domain, query: nq.query } })
    if (exists) continue
    await db.ingestionQuery.create({
      data: {
        id: uuidv4(),
        domain: nq.domain,
        source: nq.source,
        query: nq.query,
        enabled: true,
      },
    })
    added++
    console.log(`+ [${nq.domain}] ${nq.source === "hf" ? "HF daily papers" : nq.query} ← ${nq.source}`)
  }
  console.log(`✓ Thêm ${added}/${NEW_QUERIES.length} query mới`)

  // 3) tổng kết theo lĩnh vực
  const final = await db.ingestionQuery.groupBy({ by: ["domain"], _count: true, where: { enabled: true } })
  for (const g of final.sort((a, b) => a.domain.localeCompare(b.domain))) {
    console.log(`  ${g.domain}: ${g._count} query đang bật`)
  }
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
