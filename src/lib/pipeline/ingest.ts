// INGESTION ENGINE (BB 4.2, 21.1) — kho tri thức sống:
//  query từ ingestion_queries → chuỗi provider (OpenAlex→Crossref→arXiv) → dedupe (openalex_id > doi)
//  → upsert sources (trust heuristic) → graph_nodes nạp embed → cạnh cites từ references (stub node khi thiếu)
//  → watermark tăng dần (kẹp tối đa hôm nay — bài học 21.3 #3: ahead-of-print tương lai)
import { db } from "../db"
import { Prisma } from "@prisma/client"
import { embedOne, serializeEmbed } from "../embed"
import { searchWorks, type IngestedWork } from "../research/sources"
import { checkRetracted } from "../research/doi"
import { uuidv4 } from "../ids"
import type { StepRunner } from "./machine"

export function trustHeuristic(w: IngestedWork, today = new Date()): number {
  let t = 0.5
  if (w.sourceKind === "paper") t += 0.15 // journal article > preprint
  else if (w.sourceKind === "preprint") t += 0.05
  if (w.venue) t += 0.1
  if (w.abstract && w.abstract.length > 200) t += 0.1
  if (w.pubDate) {
    const ageMonths = (today.getTime() - w.pubDate.getTime()) / (1000 * 60 * 60 * 24 * 30)
    if (ageMonths <= 12) t += 0.15
    else if (ageMonths <= 36) t += 0.08
  }
  if (w.references.length >= 3) t += 0.05
  if (w.doi) t += 0.05
  return Math.round(Math.min(1, t) * 100) / 100
}

// RB 4.3 (P0) — contextual prefix trước embed: [domain · venue · năm] giúp embedding
// phân biệt cùng đề tài ở khác lĩnh vực (ràng buộc 4 domain của THE SOURCE).
// Toàn kho được re-embed một lần sau khi triển khai (scripts/reembed-v2.ts) — không
// để hai thế hệ vector lẫn lộn trong cùng index HNSW (bài học review F4).
function embedText(w: IngestedWork, domain: string): string {
  const year = w.pubDate ? w.pubDate.getUTCFullYear() : ""
  const parts = [domain, w.venue, year].filter(Boolean).join(" · ")
  return `[${parts}] ${w.title}\n${(w.abstract || "").slice(0, 1500)}`
}

async function findSourceByRef(w: IngestedWork) {
  return (
    (w.openalexId && (await db.source.findUnique({ where: { openalexId: w.openalexId } }))) ||
    (w.doi && (await db.source.findUnique({ where: { doi: w.doi } }))) ||
    (w.arxivId && (await db.source.findUnique({ where: { arxivId: w.arxivId } }))) ||
    null
  )
}

export async function upsertWork(w: IngestedWork): Promise<{ sourceId: string; created: boolean }> {
  const trust = trustHeuristic(w)
  const existing = await findSourceByRef(w)
  if (existing) {
    // upsert refresh trust (bài học 22.2 #7) + giữ isRechecked
    await db.source.update({
      where: { id: existing.id },
      data: {
        title: w.title || existing.title,
        abstract: w.abstract || existing.abstract,
        venue: w.venue || existing.venue,
        pubDate: w.pubDate ?? existing.pubDate,
        trustScore: trust,
        ingestedFrom: w.provider,
        raw: { ...((existing.raw as Record<string, unknown>) ?? {}), lastSeen: new Date().toISOString() },
      },
    })
    return { sourceId: existing.id, created: false }
  }
  const src = await db.source.create({
    data: {
      id: uuidv4(),
      doi: w.doi,
      openalexId: w.openalexId,
      arxivId: w.arxivId,
      s2Id: w.s2Id ?? null,
      title: w.title,
      abstract: w.abstract,
      authors: w.authors.filter((a) => a.name),
      venue: w.venue,
      pubDate: w.pubDate,
      trustScore: trust,
      sourceKind: w.sourceKind,
      ingestedFrom: w.provider,
      raw: { provider: w.provider, refCount: w.references.length },
    },
  })
  return { sourceId: src.id, created: true }
}

const DOMAIN_NS = "domain"
function scopeKey(domain: string): string {
  return `${DOMAIN_NS}:${domain}`
}

export async function ensurePaperNode(input: {
  sourceId: string
  domain: string
  label: string
  refId: string
  embedText?: string
  props?: Record<string, unknown>
}): Promise<string> {
  const key = scopeKey(input.domain)
  const existing = await db.graphNode.findFirst({
    where: { scopeKey: key, kind: "paper", refId: input.refId },
  })
  if (existing) {
    if (input.embedText && !existing.embed) {
      const v = await embedOne(input.embedText, "passage")
      await db.graphNode.update({ where: { id: existing.id }, data: { embed: serializeEmbed(v) } })
    }
    return existing.id
  }
  const embed = input.embedText ? serializeEmbed(await embedOne(input.embedText, "passage")) : null // null = stub node
  const node = await db.graphNode.create({
    data: {
      id: uuidv4(),
      namespace: DOMAIN_NS,
      domain: input.domain,
      kind: "paper",
      label: input.label,
      refId: input.refId,
      scopeKey: key,
      embed,
      props: (input.props ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  })
  return node.id
}

export async function upsertEdge(srcId: string, dstId: string, rel: string): Promise<void> {
  try {
    await db.graphEdge.create({ data: { srcId, dstId, rel } })
  } catch {
    // đã tồn tại (composite PK) — idempotent
  }
}

// Nạp HÀNG LOẠI node paper (stub + node có nguồn) cho references — 2 truy vấn/chunk
// thay vì 2 truy vấn/MỖI node (nâng cấp 11/2026: đồ thị lớn, bắt buộc batch)
export async function bulkEnsurePaperNodes(
  domain: string,
  items: { refId: string; label: string; sourceId?: string }[],
): Promise<Map<string, string>> {
  const key = scopeKey(domain)
  const map = new Map<string, string>()
  const uniq = [...new Map(items.map((i) => [i.refId, i])).values()].filter((i) => i.refId)
  const CHUNK = 400
  for (let c = 0; c < uniq.length; c += CHUNK) {
    const chunk = uniq.slice(c, c + CHUNK)
    const existing = await db.graphNode.findMany({
      where: { scopeKey: key, kind: "paper", refId: { in: chunk.map((i) => i.refId) } },
      select: { id: true, refId: true },
    })
    for (const n of existing) map.set(n.refId!, n.id)
    const missing = chunk.filter((i) => !map.has(i.refId))
    if (missing.length === 0) continue
    const toCreate = missing.map((i) => ({
      item: i,
      id: uuidv4(),
    }))
    await db.graphNode.createMany({
      data: toCreate.map(({ id, item }) => ({
        id,
        namespace: DOMAIN_NS,
        domain,
        kind: "paper",
        label: item.label.slice(0, 300),
        refId: item.refId,
        scopeKey: key,
        props: (item.sourceId ? { sourceId: item.sourceId } : undefined) as Prisma.InputJsonValue | undefined,
      })),
    })
    for (const { id, item } of toCreate) map.set(item.refId, id)
  }
  return map
}

export type IngestSummary = {
  queryResults: { query: string; provider: string; fetched: number; newSources: number }[]
  totalFetched: number
  newSources: number
  newNodes: number
  newEdges: number
  note?: string
}

// INGEST — mỗi query là 1 step idempotent; chạy được lặp lại mỗi ngày (cron 05:30)
export async function runIngestion(runner: StepRunner, opts?: { cap?: number }): Promise<IngestSummary> {
  const queries = await db.ingestionQuery.findMany({ where: { enabled: true } })
  const summary: IngestSummary = { queryResults: [], totalFetched: 0, newSources: 0, newNodes: 0, newEdges: 0 }
  const today = new Date()

  for (const q of queries) {
    const dayKey = new Date().toISOString().slice(0, 10)
    const stepName = `ingest:${q.domain}:${q.query.slice(0, 40)}`
    const stepKey = `ingest:${q.domain}:${q.id}:${dayKey}` // 1 chu kỳ logical/ngày — chạy lại trong ngày skip step done
    try {
      const out = await runner.runStep(stepName, stepKey, async () => {
        const cap = opts?.cap ?? 25
        // q.source = provider ưu tiên cho query này (openalex|s2|eupmc|arxiv|hf|crossref|auto) — định tuyến theo lĩnh vực (BB 19 mở rộng)
        const { works, provider, note } = await searchWorks(q.query, cap, { provider: q.source, domain: q.domain })
        const fetched = works.length
        let created = 0,
          nodes = 0,
          edges = 0
        // 1) nguồn + node chính (có embed) cho từng work — lẻ, chỉ ~cap lượt
        const edgePairs: { src: string; dstRef: string }[] = []
        for (const w of works) {
          const { sourceId, created: isNew } = await upsertWork(w)
          if (isNew) created++
          if (!w.doi && !w.openalexId && !w.arxivId) continue
          const refId = w.openalexId || w.doi || w.arxivId!
          const nodeId = await ensurePaperNode({
            sourceId,
            domain: q.domain,
            label: w.title,
            refId,
            embedText: embedText(w, q.domain),
            props: { sourceId, doi: w.doi, venue: w.venue, trust: trustHeuristic(w) },
          })
          nodes++
          for (const ref of w.references.slice(0, 30)) edgePairs.push({ src: nodeId, dstRef: ref })
        }
        // 2) tra nguồn thật theo DOI cho các ref (bulk 1 truy vấn)
        const dstRefs = [...new Set(edgePairs.map((p) => p.dstRef))]
        const doiRefs = dstRefs.filter((r) => !/^W[0-9]{5,}$/.test(r))
        const srcByDoi = new Map<string, string>()
        if (doiRefs.length > 0) {
          const found = await db.source.findMany({ where: { doi: { in: doiRefs } }, select: { id: true, doi: true } })
          for (const f of found) srcByDoi.set(f.doi!, f.id)
        }
        // 3) nạp node cho mọi ref HÀNG LOẠI (stub W-id/DOI; DOI trùng nguồn → gắn sourceId)
        const refNodeMap = await bulkEnsurePaperNodes(
          q.domain,
          dstRefs.map((ref) => ({
            refId: ref,
            label: /^W[0-9]{5,}$/.test(ref) ? `OpenAlex ${ref}` : `DOI ${ref}`,
            sourceId: srcByDoi.get(ref),
          })),
        )
        // 4) cạnh cites HÀNG LOẠI — skipDuplicates giữ idempotent theo composite PK
        if (edgePairs.length > 0) {
          await db.graphEdge.createMany({
            data: edgePairs.map((p) => ({ srcId: p.src, dstId: refNodeMap.get(p.dstRef)!, rel: "cites" })),
            skipDuplicates: true,
          })
          edges = edgePairs.length
        }
        const watermark = {
          lastRunAt: new Date().toISOString(),
          servedBy: provider,
          lastCount: fetched,
          // kẹp không vượt hôm nay (bài học 21.3 #3)
          lastMaxPubDate: new Date(Math.min(today.getTime(), Date.now())).toISOString().slice(0, 10),
        }
        await db.ingestionQuery.update({ where: { id: q.id }, data: { lastRunAt: new Date(), watermark } }) // KHÔNG đè q.source — giữ làm cấu hình provider ưu tiên
        return { fetched, created, nodes, edges, provider, note }
      })
      // StepOutcome wrapper: {result, skipped, skipReason} — đọc .result cho cả nhánh chạy mới lẫn skip (↷ done ở lượt trước)
      const o = (out.result ?? {}) as { fetched?: number; created?: number; nodes?: number; edges?: number; provider?: string; note?: string }
      summary.queryResults.push({
        query: q.query,
        provider: out.skipped ? `${o.provider ?? "crossref"} (↷ skip — đã chạy hôm nay)` : o.provider ?? "?",
        fetched: o.fetched ?? 0,
        newSources: o.created ?? 0,
      })
      summary.totalFetched += o.fetched ?? 0
      summary.newSources += o.created ?? 0
      summary.newNodes += o.nodes ?? 0
      summary.newEdges += o.edges ?? 0
      if (o.note) summary.note = o.note
    } catch (e) {
      // step lỗi → job continue với query khác, ghi vết (chân thực như blueprint 21.2: query 504 giữ nguyên failed)
      summary.queryResults.push({ query: q.query, provider: "failed", fetched: 0, newSources: 0 })
      await runner.setProgress(`ingest lỗi ở "${q.query.slice(0, 30)}": ${(e as Error).message}`)
    }
  }
  return summary
}

// Cờ "kiểm định lại" nguồn >6 tháng (BB mục 7 ③) — rà rút hồi qua Crossref
export async function recheckStaleSources(runner: StepRunner, limit = 10): Promise<{ checked: number; retractedFound: number }> {
  const cutoff = new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000)
  const stale = await db.source.findMany({
    where: {
      OR: [{ retractionCheckedAt: null }, { retractionCheckedAt: { lt: cutoff } }],
      doi: { not: null },
    },
    orderBy: [{ trustScore: "desc" }, { ingestedAt: "asc" }],
    take: limit,
  })
  let retractedFound = 0
  const checked: string[] = []
  for (const s of stale) {
    try {
      const monthKey = new Date().toISOString().slice(0, 7)
      await runner.runStep(`recheck:${s.doi}`, `recheck:${s.doi}:${monthKey}`, async () => {
        const r = await checkRetracted(s.doi!)
        // FIX rà soát 11/2026: Crossref lỗi mạng (source="unavailable") → GIỮ nguyên
        // cờ retracted cũ + không đè retractionCheckedAt (trước đây mạng lỗi xoá cờ
        // rút hồi đã biết và làm chậm lượt recheck tiếp theo 6 tháng).
        if (r.source === "unavailable") {
          return { doi: s.doi, retracted: s.retracted, note: "Crossref không phản hồi — giữ cờ cũ, thử lại lượt sau" }
        }
        await db.source.update({
          where: { id: s.id },
          data: { retracted: r.retracted, retractionCheckedAt: new Date() },
        })
        if (r.retracted) retractedFound++
        checked.push(s.doi!)
        return { doi: s.doi, retracted: r.retracted }
      })
    } catch {
      // giữ nguyên để lượt sau
    }
  }
  return { checked: checked.length, retractedFound }
}
