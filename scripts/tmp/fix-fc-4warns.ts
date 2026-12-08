// FIX KIỂM ĐỊNH CƠ KHÍ cho 4 bài pending_gate2 còn 1 cảnh báo (cosine claim↔nguồn 0.10–0.12 < 0.15):
//   17[6] claim "vài chục tài liệu độc chiếm top-k"  → ingest PoisonedRAG (arXiv 2402.07867) thật
//   15[8] claim "drift detection cần baseline + ngưỡng" → ingest Failing Loudly (arXiv 1810.11953) thật
//   16[1] claim "chú thích tốn công người"            → gán nguồn trong kho "Prompt selection matters" (cos 0.28)
//   RAGS-11[7] claim "khoảng cách chunk vs source theo độ phức tạp" → gán "Dense X Retrieval" (cos 0.27 — chính bài nghiên cứu granularity)
// Sau gán lại: chạy factCheckArticle cho cả 4 → tóm tắt mới lưu settings.factcheck (0-LLM, đúng cơ chế).
import { db } from "../../src/lib/db"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
import { upsertWork } from "../../src/lib/pipeline/ingest"
import type { IngestedWork } from "../../src/lib/research/sources"

// fetch 1 work theo arXiv id_list — parse giống arxivSearch trong src/lib/research/sources.ts
async function arxivById(id: string): Promise<IngestedWork> {
  const url = `https://export.arxiv.org/api/query?id_list=${id}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`)
  const xml = await res.text()
  const e = xml.split("<entry>")[1]
  if (!e) throw new Error(`arXiv không trả entry cho ${id}`)
  const pick = (tag: string) => {
    const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
    return m ? m[1].trim() : null
  }
  const idUrl = pick("id") || ""
  return {
    doi: pick("arxiv:doi") || null,
    openalexId: null,
    arxivId: idUrl.split("/abs/")[1] || id,
    title: (pick("title") || "").replace(/\s+/g, " "),
    abstract: (pick("summary") || "").replace(/\s+/g, " ").slice(0, 1600),
    authors: [...e.matchAll(/<name>([^<]+)<\/name>/g)].slice(0, 12).map((m) => ({ name: m[1] })),
    venue: "arXiv",
    pubDate: pick("published") ? new Date(pick("published")!) : null,
    sourceKind: "preprint",
    references: [],
    provider: "arxiv",
  }
}

async function main() {
  // ── 1) ingest 2 nguồn thật ──
  console.log("── ingest PoisonedRAG (2402.07867)…")
  const poisoned = await arxivById("2402.07867")
  if (!/poison/i.test(poisoned.title)) throw new Error(`arXiv 2408.03087 trả sai paper: ${poisoned.title}`)
  const r1 = await upsertWork(poisoned)
  console.log(`   → sourceId ${r1.sourceId.slice(0, 8)} ${r1.created ? "(mới)" : "(đã có)"} — ${poisoned.title.slice(0, 70)}`)

  console.log("── ingest Failing Loudly (1810.11953)…")
  const failing = await arxivById("1810.11953")
  if (!/Failing Loudly|Dataset Shift/i.test(failing.title)) throw new Error(`arXiv 1810.00563 trả sai paper: ${failing.title}`)
  const r2 = await upsertWork(failing)
  console.log(`   → sourceId ${r2.sourceId.slice(0, 8)} ${r2.created ? "(mới)" : "(đã có)"} — ${failing.title.slice(0, 70)}`)

  // ── 2) nguồn trong kho ──
  const promptSel = await db.source.findFirst({ where: { title: { contains: "Prompt selection matters", mode: "insensitive" } } })
  const denseX = await db.source.findFirst({ where: { title: { contains: "Dense X Retrieval", mode: "insensitive" } } })
  if (!promptSel) throw new Error("không tìm 'Prompt selection matters' trong kho")
  if (!denseX) throw new Error("không tìm 'Dense X Retrieval' trong kho")

  // ── 3) gán lại 4 claim ──
  const REASSIGN = [
    { aid: "1ca2e6fa-90b8-4a76-9e98-d114275fab1a", cite: 6, newSource: r1.sourceId, note: "17[6] → PoisonedRAG" },
    { aid: "34862933-5425-47e4-a231-34703c784f0d", cite: 8, newSource: r2.sourceId, note: "15[8] → Failing Loudly" },
    { aid: "0e52acd8-8c9c-43de-92dd-d972a97db8da", cite: 1, newSource: promptSel.id, note: "16[1] → Prompt selection matters" },
    { aid: "7346a033-f514-43bb-87b6-4da52336445f", cite: 7, newSource: denseX.id, note: "RAGS-11[7] → Dense X Retrieval" },
  ]
  for (const r of REASSIGN) {
    const link = await db.articleSource.findFirst({ where: { articleId: r.aid, citationNo: r.cite } })
    if (!link) throw new Error(`không tìm citation ${r.cite} của bài ${r.aid}`)
    await db.articleSource.update({ where: { id: link.id }, data: { sourceId: r.newSource } })
    console.log(`✓ ${r.note} — citation ${r.cite} gán lại sourceId ${r.newSource.slice(0, 8)}`)
  }

  // ── 4) chạy lại kiểm định cơ khí cả 4 ──
  for (const r of REASSIGN) {
    const a = await db.article.findUnique({ where: { id: r.aid }, select: { title: true } })
    const fc = await factCheckArticle(r.aid)
    console.log(`\n🧪 ${a?.title.slice(0, 70)}`)
    console.log(`   ${fc.failed} LỖI · ${fc.warned} cảnh báo · pass ${fc.checks.length - fc.failed - fc.warned}/${fc.checks.length}`)
    for (const c of fc.checks) {
      if (c.status !== "pass") console.log(`   ${c.status === "warn" ? "⚠️" : "✗"} [${c.citationNo}] ${c.note ?? ""} · cosine ${c.support}`)
    }
  }
}
main().finally(() => db.$disconnect())
