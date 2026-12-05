// src/lib/paths.ts — FIX 04/12 (rà soát sau triển khai K1–K4): PM2 chạy standalone
// — server.js gọi process.chdir(__dirname) → process.cwd() = .next/standalone.
// Mọi file runtime CẦN sống qua build lại (ảnh minh hoạ, manifest publish, outbox,
// báo cáo golden) phải nằm ở REPO GỐC, không nằm trong .next (bị xoá khi build).
// Dùng chung: illustrator (ghi ảnh), publish/adapters (đọc ảnh + manifest + outbox),
// eval/golden (báo cáo MD). CHÚ Ý: .env/.env.local của server-guard vẫn theo cwd
// standalone — đó là hành xử ĐÚNG (env riêng của server), không đổi.
import path from "node:path"

export function repoRoot(): string {
  const cwd = process.cwd()
  return /[\\/]\.next[\\/]standalone$/.test(cwd) ? path.resolve(cwd, "..", "..") : cwd
}
