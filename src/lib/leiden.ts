// LEIDEN-STYLE COMMUNITY DETECTION (GraphRAG Phase 2 — 11/2026)
// Gom đồ thị tri thức thành cộng đồng mỗi đêm (CONSOLIDATE) để bật chế độ truy vấn
// TOÀN CỤC (global) của GraphRAG: câu hỏi rộng → tìm cộng đồng → đọc node lõi.
//
// Thuật toán: Louvain modularity (graphology-communities-louvain) + tinh chỉnh Leiden —
// mỗi cộng đồng bị TÁCH theo thành phần liên thông, bảo đảm tính chất cốt lõi của
// Leiden: cộng đồng luôn liên thông (không có "cộng đồng rời rạc" như Louvain thuần).
import Graph from "graphology"
import louvain from "graphology-communities-louvain"
import { db } from "./db"
import { embedOne, serializeEmbed } from "./embed"
import { uuidv4 } from "./ids"

export type CommunityDetectionStats = {
  scopes: number
  communities: number
  assignedNodes: number
  largest: number
  modularity: number
  durationMs: number
}

// Leiden refinement: cộng đồng Louvain có thể chứa nhiều thành phần không nối nhau —
// tách từng thành phần liên thông thành cộng đồng riêng (Leiden đảm bảo liên thông)
function refineConnected(g: Graph, assignment: Record<string, number>): Record<string, number> {
  const byComm = new Map<number, string[]>()
  for (const [node, c] of Object.entries(assignment)) {
    let arr = byComm.get(c)
    if (!arr) {
      arr = []
      byComm.set(c, arr)
    }
    arr.push(node)
  }
  const out: Record<string, number> = {}
  let next = 0
  for (const members of byComm.values()) {
    const memberSet = new Set(members)
    const seen = new Set<string>()
    for (const m of members) {
      if (seen.has(m)) continue
      // BFS trong cộng đồng → 1 thành phần liên thông
      const component: string[] = []
      const queue = [m]
      seen.add(m)
      while (queue.length > 0) {
        const cur = queue.pop()!
        component.push(cur)
        for (const nb of g.neighbors(cur)) {
          if (memberSet.has(nb) && !seen.has(nb)) {
            seen.add(nb)
            queue.push(nb)
          }
        }
      }
      for (const n of component) out[n] = next
      next++
    }
  }
  return out
}

// Chạy phát hiện cộng đồng toàn kho, ghi vào GraphNode.community + bảng GraphCommunity.
// Idempotent: mỗi lần chạy tính lại từ đầu — kết quả mới nhất thắng (upsert), hàng cũ bị xoá.
export async function detectCommunities(minCommunitySize = 3): Promise<CommunityDetectionStats> {
  const t0 = Date.now()
  const [nodes, edges] = await Promise.all([
    db.graphNode.findMany({ select: { id: true, scopeKey: true, kind: true, label: true } }),
    db.graphEdge.findMany({ select: { srcId: true, dstId: true, weight: true } }),
  ])

  // nhóm node theo scope — không trộn lĩnh vực trong một cộng đồng
  const scopeNodes = new Map<string, { id: string; kind: string; label: string }[]>()
  for (const n of nodes) {
    let arr = scopeNodes.get(n.scopeKey)
    if (!arr) {
      arr = []
      scopeNodes.set(n.scopeKey, arr)
    }
    arr.push({ id: n.id, kind: n.kind, label: n.label })
  }

  let totalCommunities = 0
  let assignedNodes = 0
  let largest = 0
  let modularitySum = 0
  let scopeCount = 0

  for (const [scopeKey, sn] of scopeNodes) {
    const ids = new Set(sn.map((n) => n.id))
    const labelById = new Map(sn.map((n) => [n.id, n.label]))
    const g = new Graph({ type: "undirected" })
    for (const n of sn) g.addNode(n.id)
    for (const e of edges) {
      if (!ids.has(e.srcId) || !ids.has(e.dstId) || e.srcId === e.dstId) continue
      if (g.hasEdge(e.srcId, e.dstId)) {
        g.setEdgeAttribute(e.srcId, e.dstId, "weight", (g.getEdgeAttribute(e.srcId, e.dstId, "weight") ?? 0) + (e.weight ?? 1))
      } else {
        g.addEdge(e.srcId, e.dstId, { weight: e.weight ?? 1 })
      }
    }
    if (g.order < minCommunitySize || g.size === 0) {
      await db.graphNode.updateMany({ where: { scopeKey }, data: { community: null } })
      await db.graphCommunity.deleteMany({ where: { scopeKey } })
      continue
    }
    scopeCount++

    const detail = louvain.detailed(g, { getEdgeWeight: "weight" })
    const assignment = refineConnected(g, detail.communities)

    // gom thành viên + xếp hạng theo bậc (node nổi bật = hub tri thức)
    const byComm = new Map<number, { id: string; degree: number }[]>()
    for (const [nodeId, c] of Object.entries(assignment)) {
      let arr = byComm.get(c)
      if (!arr) {
        arr = []
        byComm.set(c, arr)
      }
      arr.push({ id: nodeId, degree: g.degree(nodeId) })
    }

    // cộng đồng đủ lớn, sắp theo kích thước giảm dần → đánh số c0, c1, … ổn định
    const kept = [...byComm.values()]
      .map((members) => members.sort((a, b) => b.degree - a.degree))
      .filter((members) => members.length >= minCommunitySize)
      .sort((a, b) => b.length - a.length)

    const keptKeys: string[] = []
    const keptNodeIds: string[] = []
    for (let i = 0; i < kept.length; i++) {
      const communityKey = `${scopeKey}#c${i}`
      const members = kept[i]
      // ưu tiên tiêu đề THẬT cho tóm tắt/nhãn — stub ("OpenAlex W…"/"DOI …") chỉ dùng lấp đầy
      const isStub = (l: string | undefined) => !!l && (l.startsWith("OpenAlex W") || l.startsWith("DOI "))
      const realTop = members.filter((m) => !isStub(labelById.get(m.id))).map((m) => labelById.get(m.id) ?? "")
      const stubTop = members.filter((m) => isStub(labelById.get(m.id))).map((m) => labelById.get(m.id) ?? "")
      const topLabels = [...realTop, ...stubTop].filter(Boolean).slice(0, 5)
      const label = (topLabels[0] ?? `Cộng đồng ${scopeKey}`).slice(0, 120)
      const summary = topLabels.join(" · ").slice(0, 500)
      // NIM content-safety chặn một số chủ đề nghiên cứu xã hội nhạy cảm (vd police
      // data, de-policing) với HTTP 422 "content safety screening" — FIX đêm 16/11:
      // KHÔNG chặn pipeline consolidate vì 1–2 cộng đồng như vậy; cộng đồng vẫn giữ
      // nhãn/summary, chỉ thiếu vector (globalTopCommunities đã bỏ qua embed null).
      let embed: string | null = null
      try {
        embed = serializeEmbed(await embedOne(summary || label, "passage"))
      } catch (e) {
        console.warn(`leiden: bỏ vector cộng đồng ${communityKey} — ${(e as Error).message}`)
      }
      await db.graphNode.updateMany({
        where: { id: { in: members.map((m) => m.id) } },
        data: { community: communityKey },
      })
      await db.graphCommunity.upsert({
        where: { scopeKey_communityKey: { scopeKey, communityKey } },
        create: {
          id: uuidv4(),
          scopeKey,
          communityKey,
          label,
          summary,
          memberCount: members.length,
          topLabels: topLabels as unknown as string[],
          embed,
          modularity: detail.modularity,
          computedAt: new Date(),
        },
        update: {
          label,
          summary,
          memberCount: members.length,
          topLabels: topLabels as unknown as string[],
          embed,
          modularity: detail.modularity,
          computedAt: new Date(),
        },
      })
      keptKeys.push(communityKey)
      keptNodeIds.push(...members.map((m) => m.id))
      totalCommunities++
      assignedNodes += members.length
      largest = Math.max(largest, members.length)
    }
    modularitySum += detail.modularity

    // node không thuộc cộng đồng đủ lớn / cộng đồng cũ biến mất → dọn
    if (keptNodeIds.length > 0) {
      await db.graphNode.updateMany({
        where: { scopeKey, id: { notIn: keptNodeIds } },
        data: { community: null },
      })
    } else {
      await db.graphNode.updateMany({ where: { scopeKey }, data: { community: null } })
    }
    await db.graphCommunity.deleteMany({
      where: { scopeKey, communityKey: { notIn: keptKeys } },
    })
  }

  return {
    scopes: scopeCount,
    communities: totalCommunities,
    assignedNodes,
    largest,
    modularity: scopeCount > 0 ? Math.round((modularitySum / scopeCount) * 1000) / 1000 : 0,
    durationMs: Date.now() - t0,
  }
}
