// ĐỌC ĐẦY ĐỦ CHARTER 3 ĐỀ TÀI (researchQuestions, scope, keywords, charterNote) để viết angle
import { db } from "../../src/lib/db"

const CODES = ["IDEA-2026-12-13", "IDEA-2026-12-14", "IDEA-2026-11-31"]

async function main() {
  for (const code of CODES) {
    const p = await db.project.findUnique({ where: { code } })
    if (!p) {
      console.log(`\n### ${code} → KHÔNG TỒN TẠI`)
      continue
    }
    console.log(`\n### ${code} — ${p.title}`)
    const rq = p.researchQuestions as { q: string; type?: string }[] | null
    if (Array.isArray(rq)) for (const r of rq) console.log(`  Q: ${r.q} [${r.type ?? "?"}]`)
    console.log(`  SCOPE IN: ${p.scopeIn}`)
    console.log(`  SCOPE OUT: ${p.scopeOut}`)
    console.log(`  KEYWORDS: ${JSON.stringify(p.keywords)}`)
    console.log(`  CHARTER NOTE: ${p.charterNote ?? "—"}`)
    console.log(`  productType: ${p.productType} · bookId: ${p.bookId ?? "null"} · chapterId: ${p.chapterId ?? "null"}`)
    const book = p.bookId ? await db.book.findUnique({ where: { id: p.bookId }, select: { title: true } }) : null
    console.log(`  sách: ${book?.title ?? "—"}`)
  }
}

main().finally(() => db.$disconnect())
