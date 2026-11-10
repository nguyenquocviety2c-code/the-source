// GraphRAG 2 tầng kiểu LightRAG (BB 4.9, 21.5):
//  cục bộ: vector top-k (cosine) → mở rộng 1–2 hop qua graph_edges → subgraph
//  (toàn cục Leiden thuộc Phase 2; MVP truy vấn = cục bộ — NIM không có rerank, giữ thứ tự vector + trust tie-break)
import { db } from "./db"
import { embedOne, parseEmbed, cosine } from "./embed"

export type ScoredNode = {
  id: string
  kind: string
  label: string
  props: Record<string, unknown> | null
  score: number
}

export async function vectorTopK(query: string, k = 6, opts?: { kind?: string }): Promise<ScoredNode[]> {
  const qv = await embedOne(query, "query")
  const where = opts?.kind ? { kind: opts.kind } : {}
  const nodes = await db.graphNode.findMany({ where, take: 5000 })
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

export async function graphStats() {
  const [nodes, edges, embedded, stubs] = await Promise.all([
    db.graphNode.count(),
    db.graphEdge.count(),
    db.graphNode.count({ where: { NOT: { embed: null } } }),
    db.graphNode.count({ where: { embed: null } }),
  ])
  return { nodes, edges, embedded, stubs }
}
