// BƠM PAPER GỐC THIẾU VÀO KHO NGUỒN — sửa gốc rễ cảnh báo "đối chiếu cosine yếu":
// các bài Cổng 2 claim về hệ X nhưng trích paper ngoại vi vì kho không có paper gốc.
// Dùng đúng upsertWork + ensurePaperNode của ingest (trust heuristic + graph node + embed đồng bộ).
// Nguồn metadata: arXiv API + Crossref (đã verify ID trước đó).
import { upsertWork, ensurePaperNode } from "../../src/lib/pipeline/ingest"
import type { IngestedWork } from "../../src/lib/research/sources"
import { db } from "../../src/lib/db"

async function arxiv(idNoVer: string): Promise<Partial<IngestedWork> | null> {
  const url = `https://export.arxiv.org/api/query?id_list=${idNoVer}`
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (research verification)" }, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`arXiv HTTP ${res.status} cho ${idNoVer}`)
  const xml = await res.text()
  const pick = (tag: string) => {
    const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))
    return m ? m[1].trim() : ""
  }
  const entry = xml.match(/<entry>([\s\S]*?)<\/entry>/)
  if (!entry) return null
  const e = entry[1]
  const title = (e.match(/<title>([\s\S]*?)<\/title>/) ?? [])[1]?.replace(/\s+/g, " ").trim() ?? ""
  const abstract = (e.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1]?.replace(/\s+/g, " ").trim() ?? ""
  const published = (e.match(/<published>([\s\S]*?)<\/published>/) ?? [])[1]?.trim() ?? ""
  const authors = [...e.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)].map((m) => ({ name: m[1].trim() }))
  const doiRaw = (e.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/) ?? [])[1]?.trim() ?? ""
  return {
    title,
    abstract: abstract || null,
    authors,
    venue: "arXiv (Cornell University)",
    pubDate: published ? new Date(published) : null,
    doi: doiRaw || null,
    arxivId: idNoVer,
    sourceKind: "preprint" as const,
  }
}

async function crossref(doi: string): Promise<Partial<IngestedWork> | null> {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: { "User-Agent": "TheSource/1.0 (mailto:the-source-research@proton.me)" },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Crossref HTTP ${res.status} cho ${doi}`)
  const j = (await res.json()) as { message: Record<string, unknown> }
  const m = j.message
  const title = ((m.title as string[] | undefined) ?? [])[0] ?? ""
  const abstractRaw = (m.abstract as string | undefined) ?? null
  const abstract = abstractRaw ? abstractRaw.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : null
  const authors = ((m.author as Array<{ given?: string; family?: string }> | undefined) ?? []).map((a) => ({
    name: [a.given, a.family].filter(Boolean).join(" "),
  }))
  const venue = ((m["container-title"] as string[] | undefined) ?? [])[0] ?? null
  const issued = ((m.issued as { "date-parts"?: number[][] } | undefined)?.["date-parts"] ?? [])[0]
  return {
    title,
    abstract,
    authors,
    venue,
    pubDate: issued && issued.length >= 3 ? new Date(issued[0], issued[1] - 1, issued[2]) : issued?.[0] ? new Date(issued[0], 0, 1) : null,
    doi,
    sourceKind: "paper" as const,
  }
}

// [paper, domain, mô-típ đợt này]
const SEEDS: Array<{ ref: string; provider: "arxiv" | "crossref"; domain: string; why: string }> = [
  // SiReRAG — bài "SiReRAG: Multi-Resolution Retrieval…" claim collapsing mechanism nhưng trích Graph-RAG lịch sử/CommunityKG
  { ref: "2412.06206", provider: "arxiv", domain: "formal", why: "paper gốc SiReRAG" },
  // Dense X Retrieval — bài "Proposition-Level Retrieval…" claim ranh giới proposition nhưng trích Think-on-Graph 2.0/SubgraphRAG
  { ref: "2312.06648", provider: "arxiv", domain: "formal", why: "paper gốc proposition-level retrieval" },
  // GPTCache (EMNLP 2023 NLPOSS) — bài "Semantic Caching…" claim ngưỡng tương đồng nhưng trích mmRAG/ESSI/MemOnce
  { ref: "10.18653/v1/2023.nlposs-1.24", provider: "crossref", domain: "formal", why: "paper gốc GPTCache" },
  // SCALM — semantic caching thresholds & off-topic rủi ro (trích dẫn [3]/[6] của bài Semantic Caching)
  { ref: "2406.00025", provider: "arxiv", domain: "formal", why: "semantic caching threshold" },
  // When Cache Poisoning Meets LLM Systems (NDSS 2026) — bẫy poisoning angle 143
  { ref: "10.14722/ndss.2026.240200", provider: "crossref", domain: "formal", why: "cache poisoning" },
  // Modular RAG — bài "Custom RAG Pipelines…" claim modular/custom nhưng trích CommunityKG-RAG/STAR-RAG
  { ref: "2407.21059", provider: "arxiv", domain: "formal", why: "modular/custom RAG framework" },
]

async function main() {
  for (const s of SEEDS) {
    try {
      const meta = s.provider === "arxiv" ? await arxiv(s.ref) : await crossref(s.ref)
      if (!meta || !meta.title) {
        console.log(`✗ ${s.ref}: không lấy được metadata`)
        continue
      }
      const w: IngestedWork = {
        doi: meta.doi ?? null,
        openalexId: null,
        arxivId: meta.arxivId ?? null,
        title: meta.title,
        abstract: meta.abstract ?? null,
        authors: (meta.authors ?? []).filter((a) => a.name),
        venue: meta.venue ?? null,
        pubDate: meta.pubDate ?? null,
        sourceKind: meta.sourceKind ?? "paper",
        references: [],
        provider: s.provider,
      }
      const { sourceId, created } = await upsertWork(w)
      // node đồ thị domain cho lexical/graph retrieval lục được
      await ensurePaperNode({
        sourceId,
        domain: s.domain,
        label: w.title,
        refId: w.doi ?? w.arxivId ?? sourceId,
        embedText: `[${s.domain} · ${w.venue ?? ""} · ${w.pubDate ? w.pubDate.getUTCFullYear() : ""}] ${w.title}\n${(w.abstract ?? "").slice(0, 1500)}`,
      })
      console.log(`${created ? "✓ MỚI" : "↻ cập nhật"} ${s.ref} — ${w.title.slice(0, 70)} (${s.why}) | trust OK`)
    } catch (e) {
      console.log(`✗ ${s.ref}: ${(e as Error).message.slice(0, 100)}`)
    }
  }
  await db.$disconnect()
}
main()
