// PROBE HẠ TẦNG DB — trả lời câu hỏi TB: Supabase / Cloudflare / Nemo?
// Đọc trực tiếp Postgres qua Prisma: version, extension, số bảng, index HNSW.
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const url = process.env.DATABASE_URL ?? ""
  const host = url.match(/@([^:/?]+)/)?.[1] ?? "?"
  console.log("HOST pooler :", host)

  const ver = await db.$queryRawUnsafe<{ version: string }[]>(`SELECT version() as version`)
  const v = ver[0]?.version ?? ""
  console.log("ENGINE      :", v.split(",")[0])

  const exts = await db.$queryRawUnsafe<{ extname: string }[]>(`SELECT extname FROM pg_extension ORDER BY extname`)
  console.log("EXTENSIONS  :", exts.map((e) => e.extname).join(", "))

  const tables = await db.$queryRawUnsafe<{ cnt: number }[]>(
    `SELECT count(*)::int as cnt FROM information_schema.tables WHERE table_schema='public'`,
  )
  console.log("BẢNG public :", tables[0]?.cnt)

  const hnsw = await db.$queryRawUnsafe<{ cnt: number }[]>(
    `SELECT count(*)::int as cnt FROM pg_indexes WHERE indexdef ILIKE '%hnsw%'`,
  )
  console.log("INDEX HNSW  :", hnsw[0]?.cnt)

  const [src, art, node] = await Promise.all([db.source.count(), db.article.count(), db.graphNode.count()])
  console.log("DATA        : source", src, "· article", art, "· graphNode", node)
}

main().finally(() => db.$disconnect())
