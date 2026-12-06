import { db } from "../../src/lib/db"
async function main() {
  const arts = await db.article.findMany({
    where: { status: { in: ["revision", "citation_checked"] }, lang: "en", parentArticleId: null },
    select: { title: true, status: true, settings: true, projectId: true },
  })
  for (const a of arts) {
    const s = (a.settings ?? {}) as Record<string, unknown>
    const proj = a.projectId ? await db.project.findUnique({ where: { id: a.projectId }, select: { settings: true, code: true } }) : null
    const ps = (proj?.settings ?? {}) as Record<string, unknown>
    console.log(`\n[${a.status}] ${a.title.slice(0, 70)}`)
    console.log(`  article.settings: savedAt=${(s.savedAt as string) ?? "—"} q=${(s.questions as unknown[] | undefined)?.length ?? 0} angles=${(s.angles as unknown[] | undefined)?.length ?? 0} notes=${(s.notes as string ?? "—").slice(0, 60)}`)
    if ((s.questions as unknown[] | undefined)?.length) console.log(`    q[0]: ${((s.questions as string[])[0] ?? "").slice(0, 100)}`)
    console.log(`  project ${proj?.code}: q=${(ps.questions as unknown[] | undefined)?.length ?? 0} angles=${(ps.angles as unknown[] | undefined)?.length ?? 0}`)
  }
}
main().catch((e) => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
