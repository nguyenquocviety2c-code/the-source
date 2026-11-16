// scripts/publish-remaining.ts — BB 34: đăng nốt 5 schedule Blogger còn lại sau lượt relay đầu.
// Hoàn cảnh: lượt PUBLISH đầu đăng LIVE 5 bài thì Blogger trả 429 (quota burst — đăng
// dồn dập + vá langbar), 4 bài khác chưa tới lượt (relay take:10 mỗi lượt). Bài 429
// có note "Blogger lỗi…" không khớp điều kiện relay + step :live đã done → phải
// chủ động đăng. Script gọi đúng publishToBlogger của adapter + cập nhật schedule/
// article y hệt phasePublish (note thật → idempotent, không đăng trùng lượt sau).
// Nhịp 12 giây/bài chống 429 lần nữa.
// Chạy: (unset DATABASE_URL; bun scripts/publish-remaining.ts)
import { db } from "../src/lib/db"
import { publishToBlogger } from "../src/lib/publish/adapters"

// thứ tự EN trước VI để bản VI gắn langbar trỏ bản EN (bản EN được vá ngược tự động)
const SCHEDULE_IDS = [
  "5c619501-759c-4053-a151-6052792d0183", // Creative Paradox EN
  "0e8d06ca-97e4-4b61-91f0-98b136641d71", // Creative Paradox VI
  "41b4579d-df22-49c4-aeb2-4a1b974a298f", // Algorithmic Hiring EN
  "d8e7c2c5-5c3d-4591-b574-109e5f4a5031", // Algorithmic Hiring VI
  "ae4667c7-2189-49d7-a1ca-d136adf1cb7e", // DML EN (bị 429 lượt trước)
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  for (const id of SCHEDULE_IDS) {
    const item = await db.publishSchedule.findUnique({ where: { id } })
    if (!item) {
      console.log(`❓ ${id.slice(0, 8)}: không tìm thấy schedule`)
      continue
    }
    if (item.remoteId) {
      console.log(`⏭️ ${id.slice(0, 8)}: đã LIVE từ trước (${item.remoteId.slice(0, 10)}) — bỏ qua`)
      continue
    }
    const article = await db.article.findUnique({ where: { id: item.articleId } })
    console.log(`\n━━━ đăng ${article?.lang?.toUpperCase()} — ${(article?.title ?? "").slice(0, 60)}`)
    try {
      const outcome = await publishToBlogger(item.articleId)
      if (outcome.ok) {
        await db.publishSchedule.update({
          where: { id: item.id },
          data: {
            status: "published",
            publishedAt: new Date(),
            remoteId: outcome.remoteId ?? null,
            canonicalUrl: outcome.canonicalUrl ?? null,
            note: outcome.detail,
          },
        })
        await db.article.update({
          where: { id: item.articleId },
          data: { status: "published", publishedAt: new Date() },
        })
        console.log(`  ✅ ${outcome.detail.slice(0, 130)}`)
      } else {
        await db.publishSchedule.update({ where: { id: item.id }, data: { status: "blocked", note: outcome.detail } })
        console.log(`  ❌ ${outcome.detail.slice(0, 130)}`)
      }
    } catch (e) {
      console.log(`  ❌ ngoại lệ: ${(e as Error).message.slice(0, 130)}`)
    }
    await sleep(12000) // nhịp chống 429
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
