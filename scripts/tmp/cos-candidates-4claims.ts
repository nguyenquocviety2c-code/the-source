// Tính cosine claim↔ứng viên để chọn nguồn gán lại cho 4 claim cảnh báo
// Cơ chế giống hệt factcheck.ts (embedOne query vs title+venue+abstract500)
import { db } from "../../src/lib/db"
import { embedOne, cosine } from "../../src/lib/embed"

type Cand = { label: string; sourceId: string; title: string; cos: number }

async function cosFor(claim: string, src: { title: string; venue: string | null; abstract: string | null }): Promise<number> {
  const cv = await embedOne(claim, "query")
  const sv = await embedOne(`${src.title} — ${src.venue || ""}\n${(src.abstract || "").slice(0, 500)}`, "passage")
  return Math.round(cosine(cv, sv) * 100) / 100
}

const TARGETS = [
  {
    tag: "17[6] poisoning",
    aid: "1ca2e6fa-90b8-4a76-9e98-d114275fab1a",
    cite: 6,
    kws: ["poison", "attack", "adversarial"],
  },
  {
    tag: "16[1] annotation cost",
    aid: "0e52acd8-8c9c-43de-92dd-d972a97db8da",
    cite: 1,
    kws: ["annotat", "benchmark", "evaluat"],
  },
  {
    tag: "15[8] query drift",
    aid: "34862933-5425-47e4-a231-34703c784f0d",
    cite: 8,
    kws: ["drift", "shift", "monitor"],
  },
  {
    tag: "RAGS-11[7] chunk gap",
    aid: "7346a033-f514-43bb-87b6-4da52336445f",
    cite: 7,
    kws: ["chunk", "sparse", "document", "retrieval"],
  },
]

for (const t of TARGETS) {
  const link = await db.articleSource.findFirst({
    where: { articleId: t.aid, citationNo: t.cite },
    include: { source: true },
  })
  if (!link) continue
  const claim = link.claimText ?? ""
  console.log(`\n━━━ ${t.tag} — cosine hiện tại: ${await cosFor(claim, link.source)} — claim: ${claim.slice(0, 90)}…`)

  // (a) các nguồn cùng bài
  const same = await db.articleSource.findMany({ where: { articleId: t.aid }, include: { source: true } })
  const cands: Cand[] = []
  for (const l of same) {
    if (l.citationNo === t.cite) continue
    cands.push({ label: `cùng-bài [${l.citationNo}]`, sourceId: l.sourceId, title: l.source.title, cos: await cosFor(claim, l.source) })
  }
  // (b) nguồn kho theo từ khoá (loại trùng cùng bài)
  const seen = new Set(same.map((l) => l.sourceId))
  for (const kw of t.kws) {
    const found = await db.source.findMany({
      where: { title: { contains: kw, mode: "insensitive" } } as never,
      take: 12,
    })
    for (const s of found) {
      if (seen.has(s.id)) continue
      seen.add(s.id)
      cands.push({ label: `kho '${kw}'`, sourceId: s.id, title: s.title, cos: await cosFor(claim, s) })
    }
  }
  cands.sort((a, b) => b.cos - a.cos)
  for (const c of cands.slice(0, 6)) {
    console.log(`  ${c.cos.toFixed(2)} [${c.label}] ${c.title.slice(0, 85)}`)
  }
}
await db.$disconnect()
