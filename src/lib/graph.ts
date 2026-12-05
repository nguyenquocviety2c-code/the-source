// GraphRAG 2 chế độ (BB 4.9, 21.5 + Phase 2 11/2026):
//  cục bộ: vector top-k (pgvector ANN → fallback cosine TS) → mở rộng 1–2 hop qua graph_edges → subgraph
//  toàn cục: Leiden community → tóm tắt cộng đồng được embed → khớp câu hỏi rộng với cộng đồng
// (RG-4 06/12 — SỬA sau khi verify live: NIM hosted CÓ rerank cross-encoder
// (nemotron-3.5-rerank-8b) và account ĐÃ được cấp hàm — model cũ trong kế hoạch
// RG-4 sai tên khiến probe tưởng "chưa cấp". Rerank nằm ở TIER 3 researcher
// (RERANK_PROVIDER), đường đồ thị kgpath này vẫn giữ thứ tự vector + trust
// tie-break như thiết kế gốc)
import { db } from "./db"
import { embedOne, parseEmbed, serializeEmbed, cosine } from "./embed"

export type ScoredNode = {
  id: string
  kind: string
  label: string
  props: Record<string, unknown> | null
  score: number
}

// ── pgvector fast-path: ANN ngay trong Postgres (HNSW) — loại bỏ quét cosine TS O(N) khi kho lớn ──
let pgvectorState: "on" | "off" = "off"
let pgvectorCheckedAt = 0

export async function pgvectorReady(): Promise<boolean> {
  if (pgvectorState === "on") return true
  if (Date.now() - pgvectorCheckedAt < 60_000) return false // dò lại nhiều nhất 1 phút/lần
  pgvectorCheckedAt = Date.now()
  try {
    const rows = await db.$queryRaw<{ has: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'GraphNode' AND column_name = 'vec'
      ) AS has`
    if (rows[0]?.has) {
      pgvectorState = "on"
      return true
    }
  } catch {
    // SQLite dev / chưa nâng cấp — bỏ qua
  }
  return false
}

// Đồng bộ cột vec từ embed JSON (gọi trong CONSOLIDATE mỗi đêm — node mới được nạp vector)
export async function syncVectorColumn(): Promise<{ synced: boolean; rows: number }> {
  if (!(await pgvectorReady())) return { synced: false, rows: 0 }
  try {
    const rows = await db.$executeRaw`
      UPDATE "GraphNode" SET vec = ("embed")::halfvec
      WHERE "embed" IS NOT NULL AND vec IS NULL`
    return { synced: true, rows }
  } catch {
    return { synced: false, rows: 0 }
  }
}

export async function vectorTopK(query: string, k = 6, opts?: { kind?: string; qv?: number[] }): Promise<ScoredNode[]> {
  // P1 (RB 5.2): caller truyền sẵn qv (đã embed) thì dùng lại — tránh embed cùng câu
  // hỏi nhiều lần khi local mode + kgpath + shadow chạy song song trong 1 lượt retrieve.
  const qv = opts?.qv ?? (await embedOne(query, "query"))

  // nhanh: pgvector HNSW (nếu scripts/pgvector-upgrade.ts đã chạy)
  if (await pgvectorReady()) {
    try {
      const vec = serializeEmbed(qv)
      const kind = opts?.kind ?? null
      const rows = await db.$queryRaw<
        { id: string; kind: string; label: string; props: Record<string, unknown> | null; score: number }[]
      >`
        SELECT id, kind, label, props, 1 - (vec <=> ${vec}::halfvec) AS score
        FROM "GraphNode"
        WHERE vec IS NOT NULL AND (${kind}::text IS NULL OR kind = ${kind})
        ORDER BY vec <=> ${vec}::halfvec
        LIMIT ${k}`
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        label: r.label,
        props: (r.props as Record<string, unknown> | null) ?? null,
        score: Number(r.score),
      }))
    } catch {
      // cột vec chưa backfill / cast lỗi → rơi về quét TS
    }
  }

  // chậm (đủ cho MVP): quét + cosine trong TS
  // FIX 23/11/2026: cap cũ take 5000 từ thời đồ thị ~5k node — nay kho 19.8k node
  // khiến quét fallback CHỈ THẤY 5000 node cũ nhất (node mới tàng hình hoàn toàn
  // khi cột vec bị drop giữa chừng). Nới theo quy mô đồ thị hiện tại.
  const where = opts?.kind ? { kind: opts.kind } : {}
  const nodes = await db.graphNode.findMany({ where, take: 20000 })
  const scored: ScoredNode[] = []
  for (const n of nodes) {
    const v = parseEmbed(n.embed)
    if (!v) continue
    const s = cosine(qv, v)
    if (s > 0.02) scored.push({ id: n.id, kind: n.kind, label: n.label, props: (n.props as Record<string, unknown>) ?? null, score: s })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, k)
}

// Mở rộng 1 hop từ danh sách node nguồn (recursive CTE thay bằng duyệt 2 bảng)
export async function expandHops(seedIds: string[], hops = 1): Promise<Set<string>> {
  const frontier = new Set(seedIds)
  const visited = new Set(seedIds)
  for (let h = 0; h < hops; h++) {
    if (frontier.size === 0) break
    const edges = await db.graphEdge.findMany({
      where: { OR: [{ srcId: { in: [...frontier] } }, { dstId: { in: [...frontier] } }] },
      take: 4000,
    })
    const next = new Set<string>()
    for (const e of edges) {
      if (!visited.has(e.srcId)) next.add(e.srcId)
      if (!visited.has(e.dstId)) next.add(e.dstId)
    }
    for (const id of next) visited.add(id)
    frontier.clear()
    for (const id of next) frontier.add(id)
  }
  return visited
}

// ── Chế độ TOÀN CỤC (GraphRAG global): khớp câu hỏi với cộng đồng Leiden ──
export type ScoredCommunity = {
  key: string
  scopeKey: string
  label: string
  summary: string
  memberCount: number
  topLabels: string[]
  score: number
}

export async function globalTopCommunities(query: string, k = 3, opts?: { qv?: number[] }): Promise<ScoredCommunity[]> {
  const qv = opts?.qv ?? (await embedOne(query, "query"))
  const comms = await db.graphCommunity.findMany() // số lượng nhỏ (vài chục) — quét thẳng
  const scored: ScoredCommunity[] = []
  for (const c of comms) {
    const v = parseEmbed(c.embed)
    if (!v) continue
    const s = cosine(qv, v)
    scored.push({
      key: c.communityKey,
      scopeKey: c.scopeKey,
      label: c.label,
      summary: c.summary,
      memberCount: c.memberCount,
      topLabels: (c.topLabels as unknown as string[]) ?? [],
      score: s,
    })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, k)
}

// Node paper có nguồn thật của một cộng đồng — chất liệu cho Researcher khi đi đường global
export async function communityPaperNodes(
  communityKey: string,
  limit = 8,
): Promise<{ nodeId: string; sourceId: string; label: string }[]> {
  const nodes = await db.graphNode.findMany({
    where: { community: communityKey, kind: "paper" },
    take: limit * 3,
  })
  const out: { nodeId: string; sourceId: string; label: string }[] = []
  for (const n of nodes) {
    const sid = (n.props as Record<string, unknown> | null)?.sourceId as string | undefined
    if (!sid) continue // stub node
    out.push({ nodeId: n.id, sourceId: sid, label: n.label })
    if (out.length >= limit) break
  }
  return out
}

export async function graphStats() {
  const [nodes, edges, embedded, stubs, communities] = await Promise.all([
    db.graphNode.count(),
    db.graphEdge.count(),
    db.graphNode.count({ where: { NOT: { embed: null } } }),
    db.graphNode.count({ where: { embed: null } }),
    db.graphCommunity.count(),
  ])
  return { nodes, edges, embedded, stubs, communities }
}
