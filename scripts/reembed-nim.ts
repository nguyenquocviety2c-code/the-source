// THE SOURCE — RE-EMBED TOÀN KHO SANG NIM (một lần, khi đổi EMBED_PROVIDER)
// Chạy: (set -a; source .env; set +a; bun scripts/reembed-nim.ts)
//  · Lần đầu (--fresh): xoá embed cũ (local-hash 512-dim) + cột vec rồi re-embed toàn bộ
//  · Resume (mặc định): GIỮ node đã có embed NIM, chỉ xử lý node embed IS NULL — chạy lại sau gián đoạn
//  3) Sau đó chạy `bun scripts/pgvector-upgrade.ts` để dựng lại vec(2048) + HNSW
// NIM: 1 text/lượt (bài học L17 bug #4 — batch lớn dễ 500), retry 429/5xx với backoff.
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()
const KEY = process.env.NIM_API_KEY
const MODEL = process.env.EMBED_MODEL || "nvidia/nemotron-3.5-embed-1b"

async function nimOne(text: string): Promise<number[]> {
  const clipped = text.slice(0, 1000)
  let lastErr = ""
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, input: [clipped], input_type: "passage", truncate: "END" }),
    })
    if (res.ok) {
      const json = (await res.json()) as { data: { embedding: number[] }[] }
      return json.data[0].embedding
    }
    lastErr = `HTTP ${res.status}`
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, attempt * 1500))
      continue
    }
    break
  }
  throw new Error(`NIM ${lastErr}`)
}

async function main() {
  if (!KEY) throw new Error("Thiếu NIM_API_KEY — nạp env trước khi chạy")

  const fresh = process.argv.includes("--fresh")
  if (fresh) {
    // 1) xoá toàn bộ embed cũ + vec (đổi số chiều 512 → 2048, không được trộn)
    const cleared = await db.$executeRawUnsafe(`UPDATE "GraphNode" SET "embed" = NULL, "vec" = NULL`)
    console.log(`✓ xoá ${cleared} embed cũ (local-hash 512-dim) + vec`)
  } else {
    const clearedVec = await db.$executeRawUnsafe(`UPDATE "GraphNode" SET "vec" = NULL WHERE "embed" IS NULL`)
    console.log(`✓ resume: bỏ ${clearedVec} vec mồ côi, giữ nguyên embed đã có`)
  }

  // 2) gom node paper CÒN THIẾU embed
  const nodes = await db.graphNode.findMany({ where: { kind: "paper", embed: null }, take: 20000 })
  const sourceIds = [
    ...new Set(nodes.map((n) => (n.props as Record<string, unknown> | null)?.sourceId).filter(Boolean)),
  ] as string[]
  const sources = await db.source.findMany({ where: { id: { in: sourceIds } } })
  const srcMap = new Map(sources.map((s) => [s.id, s]))
  const targets = nodes.filter((n) => srcMap.has((n.props as Record<string, unknown> | null)?.sourceId as string))
  console.log(`── re-embed ${targets.length}/${nodes.length} node paper qua NIM (${MODEL})`)

  let done = 0
  let fail = 0
  for (const n of targets) {
    const s = srcMap.get((n.props as Record<string, unknown>).sourceId as string)!
    // FIX 24/11 — phải TRÙNG KÌ TỪ TỐNG ingest (RB 4.3): [domain · venue · năm] title \n
    // abstract[:1500]. Bản cũ của script này dùng format BB 21.1 (không prefix domain)
    // → re-embed sẽ tạo 2 thế hệ format trong cùng index (bài học F4 — node ingest sau
    // 15/11 đều mang prefix). Giữ 2 chỗ đồng bộ khi sửa: pipeline/ingest.ts embedText().
    const year = s.pubDate ? s.pubDate.getUTCFullYear() : ""
    const parts = [s.domain, s.venue, year].filter(Boolean).join(" · ")
    const text = `[${parts}] ${s.title}\n${(s.abstract || "").slice(0, 1500)}`
    try {
      const v = await nimOne(text)
      await db.graphNode.update({ where: { id: n.id }, data: { embed: JSON.stringify(v) } })
      done++
      if (done % 100 === 0) console.log(`  … ${done}/${targets.length}`)
    } catch (e) {
      fail++
      console.error(`  ✗ ${(n.label || "?").slice(0, 60)}: ${(e as Error).message}`)
    }
  }
  console.log(`── xong: ${done} ok · ${fail} lỗi`)
  const stats = await db.graphNode.aggregate({ where: { NOT: { embed: null } }, _count: true })
  console.log(`── kho hiện có ${stats._count} node mang embed NIM 2048-dim`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
