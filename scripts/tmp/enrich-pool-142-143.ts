// LÀM GIÀU POOL RETRIEVAL cho 2 bài a2 còn kẹt revision (142 DSPy · 143 GPTCache):
//   1) ingest DSPy paper thật (arXiv 2310.03714) — kho DB không có paper DSPy nào,
//      rewrite cứ trích nguồn KG → kiểm định cơ khí không thể đạt.
//   2) tạo graph node (domain formal) cho các source liên quan còn THIẾU node
//      (GPTCache, When Cache Poisoning) — source có mà không có node thì dense
//      retrieval không thấy → rewrite không bao giờ trích được.
//   3) backfill cột vec (halfvec HNSW) cho node mới — vectorTopK chỉ đọc vec.
// Chạy: (unset DATABASE_URL; bun scripts/tmp/enrich-pool-142-143.ts)
import { db } from "../../src/lib/db"
import { upsertWork, ensurePaperNode } from "../../src/lib/pipeline/ingest"
import type { IngestedWork } from "../../src/lib/research/sources"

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

function embedText(w: IngestedWork, domain: string): string {
  const year = w.pubDate ? w.pubDate.getUTCFullYear() : ""
  const parts = [domain, w.venue, year].filter(Boolean).join(" · ")
  return `[${parts}] ${w.title}\n${(w.abstract || "").slice(0, 1500)}`
}

async function ensureNodeForExistingSource(titlePart: string): Promise<void> {
  const src = await db.source.findFirst({ where: { title: { contains: titlePart, mode: "insensitive" } } })
  if (!src) {
    console.log(`✗ không tìm source '${titlePart}'`)
    return
  }
  const nodes = await db.graphNode.findMany({ where: { kind: "paper" } })
  const existing = nodes.find((n) => (n.props as Record<string, unknown> | null)?.sourceId === src.id)
  if (existing) {
    console.log(`· ${titlePart}: đã có node — bỏ qua`)
    return
  }
  const refId = src.doi || src.arxivId || src.openalexId || src.id
  const nodeId = await ensurePaperNode({
    sourceId: src.id,
    domain: "formal",
    label: src.title,
    refId,
    embedText: `[formal · ${src.venue || "arXiv"} · ${src.pubDate ? src.pubDate.getUTCFullYear() : ""}] ${src.title}\n${(src.abstract || "").slice(0, 1500)}`,
    props: { sourceId: src.id, doi: src.doi, venue: src.venue, trust: src.trustScore ?? 0.5 },
  })
  console.log(`✓ node mới cho '${titlePart}': ${nodeId.slice(0, 8)} (refId ${refId})`)
}

async function main() {
  // 1) DSPy paper thật
  console.log("── ingest DSPy (2310.03714)…")
  const dspy = await arxivById("2310.03714")
  if (!/DSPy/i.test(dspy.title)) throw new Error(`arXiv 2310.03714 trả sai paper: ${dspy.title}`)
  const r = await upsertWork(dspy)
  console.log(`   sourceId ${r.sourceId.slice(0, 8)} ${r.created ? "(mới)" : "(đã có)"} — ${dspy.title.slice(0, 75)}`)
  const nodeId = await ensurePaperNode({
    sourceId: r.sourceId,
    domain: "formal",
    label: dspy.title,
    refId: dspy.arxivId!,
    embedText: embedText(dspy, "formal"),
    props: { sourceId: r.sourceId, doi: dspy.doi, venue: dspy.venue, trust: 0.6 },
  })
  console.log(`   node ${nodeId.slice(0, 8)} (domain formal)`)

  // 2) node cho source có sẵn nhưng thiếu node (pool retrieval thấy được)
  await ensureNodeForExistingSource("GPTCache")
  await ensureNodeForExistingSource("When Cache Poisoning Meets")

  // 3) backfill vec cho node mới (đúng statement của pgvector-upgrade)
  const up = await db.$executeRawUnsafe(`UPDATE "GraphNode" SET "vec" = ("embed")::halfvec WHERE "vec" IS NULL AND "embed" IS NOT NULL`)
  console.log(`✓ backfill vec: ${up} node`)
}
main().finally(() => db.$disconnect())
