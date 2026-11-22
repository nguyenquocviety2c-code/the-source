import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'fs'

// FIX 18/11 (Preview Panel trống): shell platform export sẵn DATABASE_URL
// SQLite (file:/…db/custom.db) và biến env CÓ SẴN thắng .env khi Next nạp env.
// env-guard đã chữa process.env tại boot (instrumentation), nhưng dev server
// Turbopack có thể nạp route trong worker/process khác — env ở đó vẫn là URL
// SQLite → Prisma văng "URL must start with postgresql://" → mọi API 500,
// dashboard kẹt "Đang tải". Giải pháp chắc chắn tại nơi tạo client: URL env
// không phải postgres → đọc thẳng URL postgres từ file .env/.env.local (env-guard
// đã chữa các file này tại boot bằng scripts/ts-env-restore.sh).
function resolveDatabaseUrl(): string | undefined {
  const cur = process.env.DATABASE_URL ?? ''
  if (cur.startsWith('postgresql://') || cur.startsWith('postgres://')) return undefined
  for (const f of ['.env.local', '.env']) {
    try {
      const text = readFileSync(f, 'utf-8')
      const m = text.match(/^\s*DATABASE_URL\s*=\s*((?:postgresql|postgres):\/\/[^\s]+)\s*$/m)
      if (m) {
        console.log(`[db] DATABASE_URL env sai protocol → dùng URL postgres từ ${f}`)
        return m[1].trim()
      }
    } catch {
      // file không tồn tại — thử file kế tiếp
    }
  }
  console.log('[db] CẢNH BÁO: DATABASE_URL không phải postgres và không tìm thấy URL postgres trong .env/.env.local')
  return undefined
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

const dbUrl = resolveDatabaseUrl()

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error', 'warn'],
    // undefined → Prisma tự dùng env("DATABASE_URL") như cũ; chỉ override khi
    // env hỏng và tìm được URL postgres trong file
    ...(dbUrl ? { datasources: { db: { url: dbUrl } } } : {}),
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
