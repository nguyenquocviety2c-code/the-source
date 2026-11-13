// THE SOURCE — PGVECTOR UPGRADE (GraphRAG Phase 2, 11/2026)
// Chạy: bun scripts/pgvector-upgrade.ts
// Bật pgvector ngay trong Supabase Postgres:
//  1) CREATE EXTENSION vector
//  2) Cột "vec" halfvec(EMBED_DIM) — HNSW giới hạn vector 2000 chiều nhưng halfvec tới 4000 (nemotron 2048)
//  3) Backfill vec từ embed JSON (cast text → halfvec — nguồn thật vẫn là cột "embed" JSON, swap-provider)
//  4) Chỉ mục HNSW halfvec_cosine → vectorTopK đi đường ANN, hết quét O(N) phía TS
// LƯU Ý: đổi EMBED_PROVIDER/EMBED_MODEL → chạy lại script này để dựng lại cột đúng số chiều,
// sau đó xoá "embed" + vec của node cũ để pipeline embed lại (hoặc giữ provider cũ đến khi embed xong).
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
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
