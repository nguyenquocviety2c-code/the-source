// Tìm các bài pending_gate2 bị cảnh báo kiểm định cơ khí (fail/warn > 0)
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()

async function main() {
  const arts = await db.article.findMany({
    where: { status: "pending_gate2" },
    select: {
      id: true, slug: true, title: true, updatedAt: true,
      settings: true,
    },
    orderBy: { updatedAt: "desc" },
  })
  console.log("Tổng pending_gate2:", arts.length)
  for (const a of arts) {
    const fc = (a.settings as Record<string, unknown> | null)?.factcheck as Record<string, unknown> | undefined
    if (!fc || !Number(fc.claims)) {
      console.log(`\n=== [CHƯA CÓ tóm tắt] ${a.title.slice(0, 70)}`)
      continue
    }
    const claims = Number(fc.claims), pass = Number(fc.pass) || 0, warn = Number(fc.warn) || 0, fail = Number(fc.fail) || 0
    const avg = fc.avgSupport
    const bad = fail > 0 || warn > 0
    console.log(`${bad ? "⚠️" : "✓"} ${fail}LỖI/${warn}CẢNH-BÁO`.padEnd(12), `pass ${pass}/${claims} · cosine ${avg ?? "?"} ·`, a.title.slice(0, 62))
    if (bad) console.log(`    id: ${a.id} | slug: ${a.slug.slice(0, 55)}`)
  }
  await db.$disconnect()
}
main()
