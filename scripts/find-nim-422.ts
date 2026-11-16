// Tìm chuỗi embed gây NIM 422 trong detectCommunities — chạy từng summary, in chuỗi lỗi escape
import { db } from "../src/lib/db"
import Graph from "graphology"
import louvain from "graphology-communities-louvain"
import { config } from "../src/lib/config"

async function nimStatus(text: string): Promise<{ status: number; body: string }> {
  const res = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.embed.nimKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.embed.model, input: [text.slice(0, 1000)], input_type: "passage", truncate: "END" }),
  })
  const body = res.ok ? "" : await res.text()
  return { status: res.status, body }
}

const nodes = await db.graphNode.findMany({ select: { id: true, scopeKey: true, kind: true, label: true } })
const edges = await db.graphEdge.findMany({ select: { srcId: true, dstId: true, weight: true } })
console.log("nodes:", nodes.length, "edges:", edges.length)

const scopeNodes = new Map<string, typeof nodes>()
for (const n of nodes) {
  const arr = scopeNodes.get(n.scopeKey) ?? []
  arr.push(n)
  scopeNodes.set(n.scopeKey, arr)
}

let tested = 0
for (const [scopeKey, sn] of scopeNodes) {
  const ids = new Set(sn.map((n) => n.id))
  const labelById = new Map(sn.map((n) => [n.id, n.label]))
  const g = new Graph({ type: "undirected" })
  for (const n of sn) g.addNode(n.id)
  for (const e of edges) {
    if (!ids.has(e.srcId) || !ids.has(e.dstId) || e.srcId === e.dstId) continue
    if (!g.hasEdge(e.srcId, e.dstId)) g.addEdge(e.srcId, e.dstId, { weight: e.weight ?? 1 })
  }
  if (g.order < 3 || g.size === 0) continue
  const detail = louvain.detailed(g, { getEdgeWeight: "weight" })
  const byComm = new Map<number, string[]>()
  for (const [nodeId, c] of Object.entries(detail.communities as Record<string, number>)) {
    const arr = byComm.get(c) ?? []
    arr.push(labelById.get(nodeId) ?? "")
    byComm.set(c, arr)
  }
  for (const [, members] of byComm) {
    if (members.length < 3) continue
    const isStub = (l: string) => !!l && (l.startsWith("OpenAlex W") || l.startsWith("DOI "))
    const topLabels = [...members.filter((l) => !isStub(l)), ...members.filter(isStub)].filter(Boolean).slice(0, 5)
    const label = (topLabels[0] ?? `Cộng đồng ${scopeKey}`).slice(0, 120)
    const summary = topLabels.join(" · ").slice(0, 500)
    const text = summary || label
    tested++
    const r = await nimStatus(text)
    if (r.status !== 200) {
      console.log("❌ 422 text:", JSON.stringify(text).slice(0, 600))
      // in từng mã ký tự bất thường (surrogate đơn / điều khiển)
      const weird: string[] = []
      for (let i = 0; i < text.length; i++) {
        const c = text.codePointAt(i)!
        if (c >= 0xd800 && c <= 0xdbff) {
          const next = text.codePointAt(i + 1)!
          if (!(next >= 0xdc00 && next <= 0xdfff)) weird.push(`U+${c.toString(16)} LONE-SURROGATE tại ${i}`)
        } else if (c < 32 && c !== 10) weird.push(`U+${c.toString(16)} control tại ${i}`)
      }
      console.log("   ký tự lạ:", weird.slice(0, 10).join(", ") || "không thấy bằng regex sơ bộ")
      console.log("   NIM body:", r.body.slice(0, 250))
    }
  }
}
console.log("đã test", tested, "chuỗi summary — hết")
process.exit(0)
