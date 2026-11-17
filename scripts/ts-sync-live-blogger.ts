// SYNC LIVE BLOGGER 17/11/2026 (gộp Task C): vá 16 bài đã đăng trên blog bằng
// syncLiveBloggerPost — dựng lại HTML từ contentMd (đã dọn caption ảnh AI + mục
// AI disclosure theo chỉ thị TB) + re-host ảnh local qua pomf2.lain.la + nâng
// ảnh đầu bài lên Google CDN ( sửa ảnh vỡ "chỉ có chữ IMG" trên blog live).
// Chạy: bun scripts/ts-sync-live-blogger.ts
import { PrismaClient } from "@prisma/client"
import { syncLiveBloggerPost } from "../src/lib/publish/adapters"

const db = new PrismaClient()
const scheds = await db.publishSchedule.findMany({
  where: { platform: "blogger", status: "published", remoteId: { not: null } },
  orderBy: { publishedAt: "asc" },
  select: { articleId: true },
})
const seen = new Set<string>()
let ok = 0
let fail = 0
for (const s of scheds) {
  if (seen.has(s.articleId)) continue
  seen.add(s.articleId)
  try {
    const r = await syncLiveBloggerPost(s.articleId)
    if (r.ok) ok++
    else fail++
    console.log(`${r.ok ? "OK  " : "FAIL"} ${s.articleId.slice(0, 8)} — ${r.detail.slice(0, 130)}`)
  } catch (e) {
    fail++
    console.log(`FAIL ${s.articleId.slice(0, 8)} — ${(e as Error).message.slice(0, 130)}`)
  }
}
console.log(`\nXong: ${ok} thành công, ${fail} lỗi / ${seen.size} bài live`)
await db.$disconnect()
