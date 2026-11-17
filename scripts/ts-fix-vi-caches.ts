// Vá lại các bản dịch VI đã cache trong DB bằng fixViTranslation MỚI (17/11 vòng 3:
// đồ thức lowercase + cách ly token Hán dính chữ) — rẻ hơn dịch lại toàn bộ.
import { PrismaClient } from "@prisma/client"
import { fixViTranslation } from "../src/lib/agents/writer"

const db = new PrismaClient()
const arts = await db.article.findMany({
  where: { contentVi: { not: null } },
  select: { id: true, slug: true, contentVi: true, titleVi: true },
})
for (const a of arts) {
  const before = a.contentVi!
  const after = fixViTranslation(before).contentMd
  if (after !== before) {
    await db.article.update({ where: { id: a.id }, data: { contentVi: after } })
    console.log(`FIXED ${a.slug} (${after.length - before.length >= 0 ? "+" : ""}${after.length - before.length} ký tự)`)
  } else {
    console.log(`clean ${a.slug}`)
  }
}
await db.$disconnect()
