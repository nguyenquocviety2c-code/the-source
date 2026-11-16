// THE SOURCE — RE-EMBED V2 (P0 · RB 4.3, 11/2026)
// Chạy: bun scripts/reembed-v2.ts
//
// Re-embed TOÀN KHO một lần sau khi bật contextual prefix (RB 4.3) — không để hai
// thế hệ vector lẫn lộn trong cùng index HNSW (bài học review F4). Với mỗi node
// paper CÓ nguồn thật (props.sourceId):
//  1) dựng lại text theo định dạng mới:  [domain · venue · năm] title \n abstract[:1500]
//  2) embedOne → update cột embed + đánh cờ props.embedV2=1 (script chạy lại được
//     — node đã cờ thì bỏ qua, lỗi mạng thì lượt sau tự bù)
//  3) sau cùng: chiếu lại cột vec (pgvector) cho mọi node có embed
//
// LƯU Ý: giữ nguyên provider/model/EMBED_DIM đang cấu hình — script này chỉ đổi
// ĐỊNH DẠNG TEXT, không đổi model. Nếu muốn đổi model: xem docs/GRAPHRAG-UPGRADE.md mục 3.
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

// identical với ingest.embedText (RB 4.3) — giữ 2 chỗ đồng bộ khi sửa định dạng
function buildEmbedText(domain: string | null, title: string, venue: string | null, pubDate: Date | null, abstract: string | null): string {
  const year = pubDate ? pubDate.getUTCFullYear() : ""
  const parts = [domain, venue, year].filter(Boolean).join(" · ")
  return `[${parts}] ${title}\n${(abstract || "").slice(0, 1500)}`
}

async function embedOneWithRetry(text: string, type: "query" | "passage", tries = 3): Promise<number[]> {
  let lastErr: unknown = null
  for (let i = 1; i <= tries; i++) {
    try {
      const { embedOne } = await import("../src/lib/embed")
      return await embedOne(text, type)
    } catch (e) {
      lastErr = e
      if (i < tries) await new Promise((r) => setTimeout(r, 3000 * i))
    }
  }
  throw lastErr
}

async function main() {
  const provider = process.env.EMBED_PROVIDER || "local"
  const model = process.env.EMBED_MODEL || (provider === "nim" ? "nvidia/nemotron-3.5-embed-1b" : "local-hash-v1")
  console.log(`── re-embed v2 · provider=${provider} model=${model} (RB 4.3 — contextual prefix)`)

  // nạp nguồn thật một lượt (kho ~1k–10k dòng — vừa sức bộ nhớ)
  const sources = await db.source.findMany({
    select: { id: true, title: true, venue: true, pubDate: true, abstract: true },
  })
  const srcById = new Map(sources.map((s) => [s.id, s]))
  console.log(`✓ ${sources.length} nguồn trong kho`)

  // node paper có nguồn thật (bỏ stub) — gồm cả node chưa từng có embed để bù lẫn
  const nodes = await db.graphNode.findMany({
    where: { kind: "paper" },
    select: { id: true, domain: true, props: true },
  })
  let todo = 0,
    done = 0,
    skippedV2 = 0,
    failed = 0,
    noSource = 0

  for (const n of nodes) {
    const props = (n.props as Record<string, unknown> | null) ?? {}
    const sid = props.sourceId
    if (typeof sid !== "string") continue // stub node — không có nguồn thật
    const src = srcById.get(sid)
    if (!src) {
      noSource++
      continue
    }
    if (props.embedV2 === 1) {
      skippedV2++
      continue
    }
    todo++
    const text = buildEmbedText(n.domain, src.title, src.venue, src.pubDate, src.abstract)
    try {
      const v = await embedOneWithRetry(text, "passage")
      await db.graphNode.update({
        where: { id: n.id },
        data: { embed: JSON.stringify(v), props: { ...props, embedV2: 1 } },
      })
      done++
      if (done % 50 === 0) console.log(`  … ${done} node re-embed`)
    } catch (e) {
      failed++
      console.error(`  ✗ node ${n.id}: ${(e as Error).message}`)
    }
  }

  // chiếu lại cột vec (pgvector) — full re-projection, hàng nghìn dòng là chuyện nhỏ
  let vecSynced = 0
  try {
    vecSynced = await db.$executeRawUnsafe(`UPDATE "GraphNode" SET "vec" = ("embed")::halfvec WHERE "embed" IS NOT NULL`)
  } catch {
    console.log("⚠ cột vec chưa dựng (chưa chạy pgvector-upgrade.ts) — bỏ qua chiếu vec")
  }

  console.log(`── xong: cần làm ${todo} · đã embed ${done} · lỗi ${failed} · đã v2 từ trước ${skippedV2} · thiếu nguồn ${noSource} · vec đồng bộ ${vecSynced}`)
  if (failed > 0) console.log("→ chạy LẠI script này sau vài phút: node lỗi (chưa có cờ embedV2) sẽ tự được bù — idempotent.")
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
