// scripts/republish-vi.ts — BB 34.1: đăng lại 6 bản VI đã sửa (dịch trọn vẹn + đúng thuật ngữ).
// Chiến lược:
//   · DELETE + ĐĂNG MỚI: Creative Paradox VI + DML VI — tiêu đề cũ sai nghiêm trọng
//     ("mạo chừ", "hai máy học kép") đã in vào URL → xoá bài cũ, đăng bài mới lấy URL sạch
//     từ tiêu đề mới; publishToBlogger tự vá langbar bài EN đối tác trỏ URL mới.
//   · VÁ TẠI CHỖ (sync): 4 bài còn lại — URL còn đúng, chỉ vá nội dung + tiêu đề mới.
// Chạy: (unset DATABASE_URL; bun scripts/republish-vi.ts)
import { db } from "../src/lib/db"
import { publishToBlogger, syncLiveBloggerPost } from "../src/lib/publish/adapters"
import { deleteBloggerPost, refreshAccessToken, bloggerBlogId } from "../src/lib/blogger/oauth"

// bài VI cần XOÁ + ĐĂNG MỚI (tiêu đề sai in vào URL)
const REPOST_VI_PREFIXES = ["7ec4f00c", "b10ffc3f"]
// bài VI chỉ cần VÁ TẠI CHỖ
const SYNC_VI_PREFIXES = ["a2e73a1c", "f1bf2ef9", "640e1990", "f0d1413e"]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  // 1) XOÁ + ĐĂNG MỚI
  for (const prefix of REPOST_VI_PREFIXES) {
    const vi = await db.article.findFirst({ where: { id: { startsWith: prefix } } })
    if (!vi) {
      console.log(`❓ ${prefix}: không tìm thấy bài VI`)
      continue
    }
    console.log(`\n━━━ XOÁ + ĐĂNG MỚI: ${vi.title.slice(0, 70)}`)
    const sched = await db.publishSchedule.findFirst({
      where: { articleId: vi.id, platform: "blogger", remoteId: { not: null } },
      orderBy: { publishedAt: "desc" },
    })
    if (sched?.remoteId) {
      const accessToken = await refreshAccessToken()
      await deleteBloggerPost({ accessToken, blogId: bloggerBlogId()!, postId: sched.remoteId })
      console.log(`  🗑️ đã xoá bài cũ ${sched.remoteId.slice(0, 12)} (URL: ${sched.note?.match(/https?:\/\/\S+/)?.[0]?.slice(0, 80) ?? "?"})`)
      await sleep(10000) // nhịp chống quota
    } else {
      console.log(`  ⚠️ không có remoteId — đăng mới luôn`)
    }
    const outcome = await publishToBlogger(vi.id)
    if (outcome.ok) {
      await db.publishSchedule.update({
        where: { id: sched!.id },
        data: {
          status: "published",
          publishedAt: new Date(),
          remoteId: outcome.remoteId ?? null,
          note: outcome.detail,
        },
      })
      await db.article.update({ where: { id: vi.id }, data: { status: "published", publishedAt: new Date() } })
      console.log(`  ✅ ${outcome.detail.slice(0, 140)}`)
    } else {
      await db.publishSchedule.update({ where: { id: sched!.id }, data: { status: "blocked", note: outcome.detail } })
      console.log(`  ❌ ${outcome.detail.slice(0, 140)}`)
    }
    await sleep(12000)
  }
  // 2) VÁ TẠI CHỖ
  for (const prefix of SYNC_VI_PREFIXES) {
    const vi = await db.article.findFirst({ where: { id: { startsWith: prefix } } })
    if (!vi) {
      console.log(`❓ ${prefix}: không tìm thấy bài VI`)
      continue
    }
    console.log(`\n━━━ VÁ TẠI CHỖ: ${vi.title.slice(0, 70)}`)
    const out = await syncLiveBloggerPost(vi.id)
    console.log(`  ${out.ok ? "✅" : "❌"} ${out.detail.slice(0, 140)}`)
    await sleep(10000)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
