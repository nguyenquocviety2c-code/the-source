// ĐỌC CHARTER ĐẦY ĐỦ 3 ĐỀ TÀI STT 4-6 (phần 3 RAG-BOOK-FINAL-PLAN.md):
// IDEA-2026-12-10 · IDEA-2026-12-11 · IDEA-2026-12-12
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  for (const code of ["IDEA-2026-12-10", "IDEA-2026-12-11", "IDEA-2026-12-12"]) {
    const p = await db.project.findUnique({ where: { code } })
    if (!p) {
      console.log(`\n=== ${code}: KHÔNG TỒN TẠI`)
      continue
    }
    console.log(`\n=== ${code} · ${p.status} · chapterId=${p.chapterId ?? "null"} · bookId=${p.bookId ?? "null"} · productType=${p.productType}`)
    console.log(`TIÊU ĐỀ  : ${p.title}`)
    console.log(`RQ       : ${JSON.stringify(p.researchQuestions)?.slice(0, 900)}`)
    console.log(`SCOPE IN : ${p.scopeIn?.slice(0, 400)}`)
    console.log(`SCOPE OUT: ${p.scopeOut?.slice(0, 300)}`)
    console.log(`KEYWORDS : ${JSON.stringify(p.keywords)?.slice(0, 300)}`)
    console.log(`SEEDS    : ${JSON.stringify(p.seedSources)?.slice(0, 700)}`)
    console.log(`NOTE     : ${p.charterNote?.slice(0, 400) ?? "-"}`)
    console.log(`SETTINGS : ${p.settings ? JSON.stringify(p.settings).slice(0, 300) : "-"}`)
    const arts = await db.article.findMany({ where: { projectId: p.id }, select: { status: true, lang: true } })
    console.log(`BÀI      : ${arts.length ? JSON.stringify(arts) : "chưa có"}`)
  }
}

main().finally(() => db.$disconnect())
