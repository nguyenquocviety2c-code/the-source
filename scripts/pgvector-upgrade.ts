// THE SOURCE — PGVECTOR UPGRADE (GraphRAG Phase 2, 11/2026 · P2 mở rộng FTS 15/11)
// Chạy: bun scripts/pgvector-upgrade.ts  (hoặc EMBED_DIM=2048 bun scripts/pgvector-upgrade.ts)
// Bật hạ tầng Postgres cho retrieval — 2 phần:
//  A) VECTOR (GraphNode): 1) CREATE EXTENSION vector
//     2) Cột "vec" halfvec(EMBED_DIM) — HNSW giới hạn 2000 chiều, halfvec tới 4000 (nemotron 2048)
//     3) Backfill vec từ embed JSON (nguồn thật vẫn là cột "embed" JSON, swap-provider)
//     4) Chỉ mục HNSW halfvec_cosine → vectorTopK đi đường ANN
//  B) FULL-TEXT SEARCH (Source, P2 · RB 4.1b/9.7):
//     5) Cột "fts" tsvector GENERATED ALWAYS (title + abstract, english) STORED
//     6) Chỉ mục GIN → lexicalRetrieveSources đi đường Postgres FTS thay quét JS
// LƯU Ý: đổi EMBED_PROVIDER/EMBED_MODEL → chạy lại script này (phần A) để dựng lại
// cột đúng số chiều; sau MỌI `bun run db:push` cột vec + fts đều bị drop (cột ngoài
// schema Prisma) → CHẠY LẠI script này. GENERATED STORED tự tính lại, không cần backfill.
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const dim = parseInt(process.env.EMBED_DIM || "512", 10)
  if (!Number.isFinite(dim) || dim <= 0) throw new Error("EMBED_DIM không hợp lệ")
  console.log(`── pgvector upgrade · vector(${dim}) — khớp EMBED_DIM hiện tại`)

  await db.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector`)
  console.log("✓ extension vector")

  // dựng lại cột đúng số chiều (idempotent) — halfvec: HNSW chấp nhận tới 4000 chiều
  await db.$executeRawUnsafe(`ALTER TABLE "GraphNode" DROP COLUMN IF EXISTS "vec"`)
  await db.$executeRawUnsafe(`ALTER TABLE "GraphNode" ADD COLUMN "vec" halfvec(${dim})`)
  console.log(`✓ cột vec halfvec(${dim})`)

  const backfill = await db.$executeRawUnsafe(`
    UPDATE "GraphNode" SET "vec" = ("embed")::halfvec WHERE "embed" IS NOT NULL`)
  console.log(`✓ backfill ${backfill} node từ embed JSON`)

  await db.$executeRawUnsafe(`DROP INDEX IF EXISTS "GraphNode_vec_hnsw"`)
  await db.$executeRawUnsafe(`CREATE INDEX "GraphNode_vec_hnsw" ON "GraphNode" USING hnsw ("vec" halfvec_cosine_ops)`)
  console.log("✓ chỉ mục HNSW (halfvec cosine)")

  const stats = await db.$queryRaw<{ total: bigint; with_vec: bigint }[]>`
    SELECT count(*) AS total, count("vec") AS with_vec FROM "GraphNode"`
  console.log(`── tổng ${stats[0]?.total ?? "?"} node · ${stats[0]?.with_vec ?? "?"} node có vector`)

  // ── B) P2 (RB 4.1b/9.7) — Postgres FTS cho lexical: tsvector GENERATED + GIN ──
  await db.$executeRawUnsafe(`ALTER TABLE "Source" DROP COLUMN IF EXISTS "fts"`)
  await db.$executeRawUnsafe(`
    ALTER TABLE "Source" ADD COLUMN "fts" tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(abstract, ''))) STORED`)
  console.log("✓ cột fts tsvector GENERATED (title + abstract, english)")

  await db.$executeRawUnsafe(`DROP INDEX IF EXISTS "Source_fts_gin"`)
  await db.$executeRawUnsafe(`CREATE INDEX "Source_fts_gin" ON "Source" USING gin ("fts")`)
  console.log("✓ chỉ mục GIN (fts)")

  const ftsStats = await db.$queryRaw<{ total: bigint; with_fts: bigint }[]>`
    SELECT count(*) AS total, count("fts") AS with_fts FROM "Source"`
  console.log(`── tổng ${ftsStats[0]?.total ?? "?"} nguồn · ${ftsStats[0]?.with_fts ?? "?"} nguồn có fts`)
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
