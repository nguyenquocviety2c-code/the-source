// Dump charter 3 đề tài cuối danh sách chốt (stt 10/11/12)
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  for (const code of ["IDEA-2026-11-75", "IDEA-2026-12-15", "IDEA-2026-12-16"]) {
    const p = await db.project.findUnique({
      where: { code },
      include: { chapter: true, articles: { select: { status: true } } },
    })
    if (!p) {
      console.log(`\n### ${code} → KHÔNG TỒN TẠI`)
      continue
    }
    console.log(`\n### ${code} — ${p.title}`)
    console.log(`status: ${p.status} · chương: ${p.chapter?.order} ${p.chapter?.title} · bài: ${p.articles.length}`)
    console.log(`scopeIn: ${p.scopeIn}`)
    console.log(`scopeOut: ${p.scopeOut}`)
    console.log(`keywords: ${JSON.stringify(p.keywords)}`)
    console.log(`researchQuestions: ${JSON.stringify(p.researchQuestions, null, 1).slice(0, 1200)}`)
    console.log(`productType: ${p.productType} · settings hiện có: ${p.settings ? "có" : "không"}`)
  }
}

main().finally(() => db.$disconnect())
