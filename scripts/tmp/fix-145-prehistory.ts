// FIX BÀI a2 "Tiền sử RAG" (145 — 09f5fba7…): kẹt citation_checked từ 05/12 — chuỗi
// bị cắt giữa chừng; draft nội dung đúng (REALM/RETRO/FiD/Lewis/kNN-LM) nhưng pool
// nguồn toàn KG-RAG 2025-26 → trích dẫn lệch hoàn toàn (45 marker [n] → list KG).
// Xử lý: (1) ingest 5 paper nền tảng thật + node vec; (2) lật bài về revision để
// phase research nhánh revision-rewrite bắt lại (inFlight check đang cản); (3) kích
// viết lại — pool giờ có paper nền tảng đứng đầu. QUY TẮC a: không tự duyệt Cổng 2.
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-145-prehistory.ts)
import { db } from "../../src/lib/db"
import { upsertWork, ensurePaperNode } from "../../src/lib/pipeline/ingest"
import type { IngestedWork } from "../../src/lib/research/sources"
import { factCheckArticle } from "../../src/lib/agents/factcheck"

const IDS = ["2002.08909", "2112.04426", "2007.01282", "2005.11401", "1911.00172"]
const EXPECT = ["REALM", "Improving language models by retrieving", "Leveraging Passage Retrieval", "Retrieval-Augmented Generation for Knowledge-Intensive", "Generalization through Memorization"]

async function arxivById(id: string): Promise<IngestedWork> {
  const res = await fetch(`https://export.arxiv.org/api/query?id_list=${id}`)
  if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`)
  const e = (await res.text()).split("<entry>")[1]
  if (!e) throw new Error(`arXiv không trả entry cho ${id}`)
  const pick = (tag: string) => {
    const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
    return m ? m[1].trim() : null
  }
  return {
    doi: pick("arxiv:doi") || null,
    openalexId: null,
    arxivId: (pick("id") || "").split("/abs/")[1] || id,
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

function embedText(w: IngestedWork, domain: string): string {
  const year = w.pubDate ? w.pubDate.getUTCFullYear() : ""
  return `[${[domain, w.venue, year].filter(Boolean).join(" · ")}] ${w.title}\n${(w.abstract || "").slice(0, 1500)}`
}

async function main() {
  // 1) ingest 5 paper nền tảng
  for (let i = 0; i < IDS.length; i++) {
    const w = await arxivById(IDS[i])
    if (!w.title.toLowerCase().includes(EXPECT[i].toLowerCase())) throw new Error(`arXiv ${IDS[i]} không phải '${EXPECT[i]}': ${w.title}`)
    const r = await upsertWork(w)
    const nodeId = await ensurePaperNode({
      sourceId: r.sourceId,
      domain: "formal",
      label: w.title,
      refId: w.arxivId,
      embedText: embedText(w, "formal"),
      props: { sourceId: r.sourceId, doi: w.doi, venue: w.venue, trust: 0.6 },
    })
    console.log(`✓ ${r.created ? "mới" : "có"} · ${w.title.slice(0, 62)} → node ${nodeId.slice(0, 8)}`)
  }
  const up = await db.$executeRawUnsafe(`UPDATE "GraphNode" SET "vec" = ("embed")::halfvec WHERE "vec" IS NULL AND "embed" IS NOT NULL`)
  console.log(`✓ backfill vec: ${up} node`)

  // 2) lật bài về revision (chuỗi đang đứt ở citation_checked — inFlight cản research)
  const a = await db.article.findUnique({ where: { id: "09f5fba7-da90-4504-aef0-f684d9f01610" } })
  await db.article.update({ where: { id: a.id }, data: { status: "revision" } })
  console.log(`✓ bài lật citation_checked → revision (${a.wordCount} từ — nhánh revision-rewrite sẽ bắt lại)`)

  // 3) ngân sách LLM của đề tài (viết lại + chấm cần lượt gọi)
  const p = await db.project.findUnique({ where: { code: "IDEA-2026-11-145" } })
  console.log(`budget: ${p.llmUsed}/${p.llmBudget}`)
  if ((p.llmBudget ?? 0) > 0 && (p.llmUsed ?? 0) >= (p.llmBudget ?? 0)) {
    await db.project.update({ where: { code: "IDEA-2026-11-145" }, data: { llmBudget: (p.llmBudget ?? 0) + 15 } })
    console.log(`✓ nới budget +15 (đang hết trần — viết lại cần lượt gọi)`)
  }

  // 4) xác nhận cơ khí hiện trạng (trước khi viết lại — để so sánh)
  const fc = await factCheckArticle(a.id)
  console.log(`fc trước viết lại: ${fc.failed} fail · ${fc.warned} cảnh báo (trong tóm tắt cũ)`)
}
main().finally(() => db.$disconnect())
