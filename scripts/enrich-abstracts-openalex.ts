// THE SOURCE — LÀM GIÀU ABSTRACT TỪ OPENALEX (23/11/2026)
// Chạy: (unset DATABASE_URL; bun scripts/enrich-abstracts-openalex.ts)
//
// Bối cảnh: 71/194 nguồn eupmc mới ingest không có abstract (nhiều bản ghi Elsevier
// trên Europe PMC không kèm abstract) → node embed chỉ có title → cosine cơ khí của
// factcheck/reviewer (BB 33) về 0 → bài CSS-2026-11-3 bị gác oan "trích dẫn không
// liên quan" dù nguồn là bài Rescorla-Wagner thật. OpenAlex giữ abstract_inverted_index
// cho hầu hết DOI — script này:
//  1) tìm Source thiếu abstract (<200 ký tự) có DOI
//  2) tra OpenAlex theo DOI → dựng lại abstract từ inverted index
//  3) cập nhật Source.abstract (giữ openalexId khi tìm thấy) + re-embed GraphNode
//     đúng định dạng prefix ingest ([domain · venue · năm] title + abstract)
//     + đồng bộ cột vec NGAY (không chờ CONSOLIDATE đêm)
// Idempotent: nguồn đã có abstract ≥200 ký tự thì bỏ qua.
import { db } from "../src/lib/db"
import { embedOne, serializeEmbed } from "../src/lib/embed"

function oaAbstract(inv?: Record<string, number[]>): string | null {
  if (!inv) return null
  const positions: { i: number; w: string }[] = []
  for (const [word, idx] of Object.entries(inv)) for (const i of idx) positions.push({ i, w: word })
  positions.sort((a, b) => a.i - b.i)
  return positions.map((p) => p.w).join(" ").slice(0, 1600) || null
}

async function main() {
  const need = await db.source.findMany({
    where: { doi: { not: null }, OR: [{ abstract: null }, { abstract: { lt: "" } }] },
    // Prisma không lọc độ dài chuỗi trực tiếp — lọc JS ở dưới
    select: { id: true, doi: true, title: true, abstract: true, venue: true, pubDate: true, openalexId: true },
    take: 500,
  })
  const targets = need.filter((s) => !s.abstract || s.abstract.length < 200)
  console.log(`Nguồn thiếu abstract (có DOI): ${targets.length}`)
  let enriched = 0
  let reembedded = 0
  for (const s of targets) {
    try {
      const res = await fetch(`https://api.openalex.org/works/https://doi.org/${s.doi}`)
      if (!res.ok) continue
      const w = (await res.json()) as {
        id?: string
        abstract_inverted_index?: Record<string, number[]>
      }
      const abstract = oaAbstract(w.abstract_inverted_index)
      if (!abstract || abstract.length < 200) continue
      const oaId = w.id ? w.id.replace("https://openalex.org/", "") : null
      await db.source.update({
        where: { id: s.id },
        data: { abstract, openalexId: !s.openalexId && oaId ? oaId : undefined },
      })
      enriched++
      // re-embed node paper tương ứng (đúng định dạng embedText của ingest)
      const node = await db.graphNode.findFirst({
        where: { kind: "paper", props: { path: ["sourceId"], equals: s.id } },
        select: { id: true, domain: true },
      })
      if (node) {
        const year = s.pubDate ? s.pubDate.getUTCFullYear() : ""
        const parts = [node.domain ?? "", s.venue ?? "", year].filter(Boolean).join(" · ")
        const text = `[${parts}] ${s.title}\n${abstract.slice(0, 1500)}`
        const embed = serializeEmbed(await embedOne(text, "passage"))
        await db.graphNode.update({ where: { id: node.id }, data: { embed } })
        await db.$executeRaw`UPDATE "GraphNode" SET vec = ("embed")::halfvec WHERE id = ${node.id} AND "embed" IS NOT NULL`
        reembedded++
      }
      await new Promise((r) => setTimeout(r, 120)) // nhịp lễ phép với OpenAlex
    } catch {
      // lỗi từng nguồn — bỏ qua, lượt sau chạy lại (idempotent)
    }
  }
  console.log(`✓ Làm giàu ${enriched} abstract · re-embed ${reembedded} node`)
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
