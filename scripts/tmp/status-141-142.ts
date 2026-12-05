// TRẠNG THÁI IDEA-141/142 — project + article đang ở đâu trong pipeline
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  for (const code of ["IDEA-2026-11-141", "IDEA-2026-11-142"]) {
    const p = await db.project.findUnique({ where: { code }, include: { articles: true } })
    if (!p) {
      console.log(code, "→ KHÔNG TỒN TẠI")
      continue
    }
    console.log(
      `\n${code} · ${p.title?.slice(0, 60)}\n  status: ${p.status} · articles: ${p.articles.length}`,
    )
    for (const a of p.articles) {
      console.log(
        `  - [${a.lang}] ${a.title?.slice(0, 50)} · ${a.status} · ${a.wordCount} từ · ${a.coverImage ?? "không cover"}`,
      )
    }
  }
}

main().finally(() => db.$disconnect())
