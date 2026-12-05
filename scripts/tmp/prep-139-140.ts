// Chuẩn bị 139/140: chapter, tier + không có job research đang chạy (tránh xung đột)
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
async function main() {
  for (const code of ["IDEA-2026-11-139", "IDEA-2026-11-140"]) {
    const p = await db.project.findUnique({
      where: { code },
      select: {
        id: true, status: true, productType: true, domain: true,
        chapter: { select: { order: true, title: true } },
      },
    })
    console.log(code, "→", p?.status, "| tier:", p?.tier, "| ch:", p?.chapter?.order, p?.chapter?.title?.slice(0, 60))
  }
  const running = await db.job.findMany({
    where: { status: "running" },
    select: { id: true, jobType: true, createdAt: true },
  })
  console.log("job running:", running.length ? running.map((j) => `${j.jobType} ${j.id.slice(0, 8)} @${j.createdAt.toISOString().slice(11, 16)}`).join(", ") : "(không có)")
  await db.$disconnect()
}
main()
