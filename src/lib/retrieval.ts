// RETRIEVAL THUẦN (P1 · RB 3, 5.2 — 11/2026) — TIER 0 router mềm + TIER 1 fuse.
// KHÔNG có call LLM nào trong file này (rerank + CRAG-lite là TIER 3 — nằm ở
// agents/researcher.ts). Layer này phục vụ 3 nơi dùng chung:
//   1. collectSourcesV2 (researcher — pipeline thật)
//   2. Shadow mode RB 8.4 (chạy song song, chỉ TIER 0–1, ghi RetrievalEval)
//   3. Golden set RB 8 (scripts/golden-set-*.ts — đo baseline offline)
//
// Router mềm theo type câu hỏi (charter: mô tả | nhân quả | dự báo):
//   mô tả  → local   (dense k=6 + láng giềng 1-hop — sửa F13 + lexical k=20 → RRF)
//   nhân quả → kgpath (RB 5.2: duyệt cạnh CÓ HƯỚNG cites/uses_method 2-hop, bậc ≤10)
//   dự báo → global (cộng đồng Leiden; P2 thay bằng digest domain)
// Cascade: mode đầu < 3 nguồn trust ≥ 0.5 → rơi xuống mode kế (mode không tồn
// tại thì bỏ qua — không chặn). Fuse cuối cùng RRF mọi danh sách sẵn có.
import { db } from "./db"
import { vectorTopK, globalTopCommunities, communityPaperNodes, type ScoredNode } from "./graph"
import { embedOne, parseEmbed, cosine } from "./embed"
import { lexicalRetrieveSources } from "./lexical"
import { config } from "./config"

export const Q_TYPES = ["mô tả", "nhân quả", "dự báo"] as const
export type QType = (typeof Q_TYPES)[number]

export function normalizeQType(t: unknown): QType | null {
  return Q_TYPES.includes(t as QType) ? (t as QType) : null
}

// Cache vector câu hỏi (dùng chung local/kgpath/shadow trong 1 lượt retrieve —
// tránh gọi NIM embed lặp lại cùng chuỗi). Bounded 256 câu, xoá sạch khi đầy.
const qvCache = new Map<string, number[]>()
export async function embedQueryCached(q: string): Promise<number[]> {
  let v = qvCache.get(q)
  if (!v) {
    v = await embedOne(q, "query")
    if (qvCache.size > 256) qvCache.clear()
    qvCache.set(q, v)
  }
  return v
}

// ── RB 4.1 — RRF (Reciprocal Rank Fusion) k=60. Fuse ở tầm SOURCE: mọi danh sách
// đã ánh xạ node → sourceId trước khi vào đây (bài học review F2). Rank 1-based.
export function rrfFuse(lists: string[][], k = 60): Map<string, number> {
  const out = new Map<string, number>()
  for (const list of lists) {
    list.forEach((id, i) => out.set(id, (out.get(id) ?? 0) + 1 / (k + i + 1)))
  }
  return out
}

// Lọc trust ≥ 0.5 + chưa rút hồi — 1 truy vấn batch (chuẩn mọi mode, RB 3 TIER 1)
export async function trustFilterSourceIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const rows = await db.source.findMany({
    where: { id: { in: ids }, retracted: false, trustScore: { gte: 0.5 } },
    select: { id: true },
  })
  return new Set(rows.map((r) => r.id))
}

// Ánh xạ node paper → sourceId (bỏ stub không có nguồn thật — RB 4.1)
export function nodeSourceId(n: { props: unknown }): string | null {
  const sid = (n.props as Record<string, unknown> | null)?.sourceId
  return typeof sid === "string" ? sid : null
}

// ── RB 5.2 — KG PATH MODE (câu hỏi nhân quả) ─────────────────────────────
// ── RG-1 (RAGS-01 · 24/11): PERSONALIZED PAGERANK thay duyệt BFS ──────────
// BFS cũ trả danh sách theo thứ tự hop (seed → hop1 → hop2) — rrfFuse chấm
// điểm THEO VỊ TRÍ trong list: node rìa hop-1 luôn đứng trên node hub hop-2
// dù được trích dẫn gấp nhiều lần (đúng "memory-induced degradation" RAGS-01
// mô tả). PPR thay thế: điểm dồn theo có bao nhiêu bằng chứng đồng thời từ
// vùng seed trỏ tới node — hub được nhiều paper trích càng lên, node rìa
// không ai nhắc rơi khỏi top.
// Thiết kế (hồ sơ docs/RAGS-UPGRADES.md mục 2.3):
//   1. seed vectorTopK (trọng số khởi đầu 0.85^rank — seed tốt kéo mạnh hơn)
//   2. nạp subgraph 2-hop bằng ĐÚNG truy vấn Prisma của BFS cũ (take 2000
//      cạnh/hop, bậc ≤ degreeCap) nhưng gom TOÀN BỘ cạnh → adjacency trong JS
//   3. power iteration p = 0.15·s + 0.85·M·p trên cạnh cites CÓ HƯỚNG src→dst,
//      20 vòng hoặc early-stop Δ < 1e-6 (≈ 400k phép cộng — mili-giây, 0 LLM)
//   4. top ~24 node theo điểm PPR → relevance gate TỪNG NODE (cosine ≥ 0.3 với
//      câu hỏi, chống lan toả trôi chủ đề TẠI NGUỒN — danh sách vào RRF sạch)
//      → ánh xạ sourceId (bỏ stub).
// Rollback: RETRIEVAL_KG=bfs (flag con độc lập — không động RETRIEVAL_MODE=v1).
const KG_GATE_MIN = 0.3 // ngưỡng gate khởi đầu RG-2.4 — chốt sau số liệu (RB 10)
export async function kgPathList(
  query: string,
  opts?: { qv?: number[]; seedK?: number; hops?: number; degreeCap?: number },
): Promise<{ sourceIds: string[]; nodeIds: string[] }> {
  if (config.retrievalKg === "bfs") return kgPathListBfs(query, opts)
  return kgPathListPpr(query, opts)
}

// ── RG-1 · thân PPR (mặc định) ────────────────────────────────────────────
async function kgPathListPpr(
  query: string,
  opts?: { qv?: number[]; seedK?: number; hops?: number; degreeCap?: number },
): Promise<{ sourceIds: string[]; nodeIds: string[] }> {
  const seedK = opts?.seedK ?? 4
  const hops = opts?.hops ?? 2
  const degreeCap = opts?.degreeCap ?? 10
  const seeds = await vectorTopK(query, seedK, { kind: "paper", qv: opts?.qv })
  if (seeds.length === 0) return { sourceIds: [], nodeIds: [] }
  const seedIds = seeds.map((s) => s.id)

  // (1) nạp subgraph 2-hop — cùng truy vấn Prisma của BFS cũ, gom hết cạnh
  const frontier = [...seedIds]
  const edgeList: { src: string; dst: string; w: number }[] = []
  const seenEdge = new Set<string>()
  const inGraph = new Set(seedIds)
  for (let h = 0; h < hops; h++) {
    if (frontier.length === 0) break
    const edges = await db.graphEdge.findMany({
      where: { srcId: { in: frontier }, rel: { in: ["cites", "uses_method"] } },
      orderBy: [{ weight: "desc" }, { dstId: "asc" }],
      take: 2000,
    })
    const perSrc = new Map<string, number>()
    const next: string[] = []
    for (const e of edges) {
      const used = perSrc.get(e.srcId) ?? 0
      if (used >= degreeCap) continue // giới hạn bậc (RB 5.2 #2)
      perSrc.set(e.srcId, used + 1)
      const key = `${e.srcId}>${e.dstId}`
      if (!seenEdge.has(key)) {
        seenEdge.add(key)
        edgeList.push({ src: e.srcId, dst: e.dstId, w: e.weight })
      }
      if (!inGraph.has(e.dstId)) {
        inGraph.add(e.dstId)
        next.push(e.dstId)
      }
    }
    frontier.length = 0
    frontier.push(...next)
  }

  // (2) phân bố seed s (0.85^rank chuẩn hoá) + out-adjacency theo trọng số
  const s = new Map<string, number>()
  let sTotal = 0
  seeds.forEach((sd, i) => {
    const w = Math.pow(0.85, i)
    s.set(sd.id, w)
    sTotal += w
  })
  if (sTotal <= 0) sTotal = 1
  for (const [k, v] of s) s.set(k, v / sTotal)

  const outW = new Map<string, number>()
  for (const e of edgeList) outW.set(e.src, (outW.get(e.src) ?? 0) + e.w)

  // (3) power iteration: p' = 0.15·s + 0.85·Mᵀ·p trên cạnh có hướng src→dst
  //     (paper B được nhiều A trong vùng trích dẫn → điểm B dồn — RAGS-01).
  //     Node dangling (không có cạnh ra) mất khối lượng → chuẩn hoá lại tổng = 1
  //     mỗi vòng (phân phối lại tỉ lệ — chỉ cần thứ hạng tương đối).
  const DAMPING = 0.85
  const p = new Map<string, number>(s)
  for (let it = 0; it < 20 && edgeList.length > 0; it++) {
    const np = new Map<string, number>()
    for (const [k, v] of s) np.set(k, (1 - DAMPING) * v) // teleport theo seed
    for (const e of edgeList) {
      const wsrc = outW.get(e.src) || 1
      np.set(e.dst, (np.get(e.dst) ?? 0) + DAMPING * (p.get(e.src) ?? 0) * (e.w / wsrc))
    }
    let total = 0
    for (const v of np.values()) total += v
    if (total <= 0) break
    let delta = 0
    for (const [k, v] of np) {
      const nv = v / total
      delta = Math.max(delta, Math.abs(nv - (p.get(k) ?? 0)))
      p.set(k, nv)
    }
    if (delta < 1e-6) break // early-stop hội tụ
  }

  // (4) top ~24 node theo PPR → nạp rows → gate relevance từng node → sourceId
  const ranked = [...p.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24)
  const rows = ranked.length
    ? await db.graphNode.findMany({
        where: { id: { in: ranked.map(([id]) => id) }, kind: "paper" },
        select: { id: true, props: true, embed: true },
      })
    : []
  const byId = new Map(rows.map((r) => [r.id, r]))
  const qv = opts?.qv ?? (await embedQueryCached(query))
  const seedSet = new Set(seedIds)
  const finalNodeIds: string[] = []
  const sourceIds: string[] = []
  const seenSource = new Set<string>()
  for (const [id] of ranked) {
    const n = byId.get(id)
    if (!n) continue
    const sid = nodeSourceId(n)
    if (!sid || seenSource.has(sid)) continue
    const nv = parseEmbed(n.embed)
    if (!nv) continue // không đo được → không vào danh sách đồ thị (an toàn)
    // RG-1 gate: node LAN TOẢ phải còn liên quan câu hỏi (cosine ≥ 0.3 với
    // vector câu hỏi — chống memory-induced degradation tại nguồn). Seed là
    // gốc xuất phát (đã qua xếp hạng dense) — không gate lại.
    if (!seedSet.has(id) && cosine(qv, nv) < KG_GATE_MIN) continue
    seenSource.add(sid)
    finalNodeIds.push(id)
    sourceIds.push(sid)
  }
  return { sourceIds, nodeIds: finalNodeIds }
}

// ── RG-1 · thân BFS cũ (giữ làm rollback qua RETRIEVAL_KG=bfs) ───────────
async function kgPathListBfs(
  query: string,
  opts?: { qv?: number[]; seedK?: number; hops?: number; degreeCap?: number },
): Promise<{ sourceIds: string[]; nodeIds: string[] }> {
  const seedK = opts?.seedK ?? 4
  const hops = opts?.hops ?? 2
  const degreeCap = opts?.degreeCap ?? 10
  const seeds = await vectorTopK(query, seedK, { kind: "paper", qv: opts?.qv })
  const seedIds = seeds.map((s) => s.id)

  const visited = new Set(seedIds)
  const reached: string[] = [] // thứ tự BFS (hop 1 rồi hop 2)
  let frontier = seedIds
  for (let h = 0; h < hops; h++) {
    if (frontier.length === 0) break
    const edges = await db.graphEdge.findMany({
      where: { srcId: { in: frontier }, rel: { in: ["cites", "uses_method"] } },
      orderBy: [{ weight: "desc" }, { dstId: "asc" }],
      take: 2000,
    })
    const perSrc = new Map<string, number>()
    const next: string[] = []
    for (const e of edges) {
      const used = perSrc.get(e.srcId) ?? 0
      if (used >= degreeCap) continue // giới hạn bậc (RB 5.2 #2)
      perSrc.set(e.srcId, used + 1)
      if (!visited.has(e.dstId)) {
        visited.add(e.dstId)
        next.push(e.dstId)
      }
    }
    reached.push(...next)
    frontier = next
  }

  // nạp node rows một lượt, lọc paper + có sourceId (bỏ stub — RB 4.1)
  const allIds = [...new Set([...seedIds, ...reached])]
  const nodes = allIds.length
    ? await db.graphNode.findMany({ where: { id: { in: allIds }, kind: "paper" }, select: { id: true, props: true } })
    : []
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const finalNodeIds: string[] = []
  const sourceIds: string[] = []
  const seenSource = new Set<string>()
  for (const id of allIds) {
    const n = nodeById.get(id)
    if (!n) continue
    const sid = nodeSourceId(n)
    if (!sid || seenSource.has(sid)) continue
    seenSource.add(sid)
    finalNodeIds.push(id)
    sourceIds.push(sid)
  }
  return { sourceIds, nodeIds: finalNodeIds }
}

// ── F13 FIX — láng giềng 1-hop THẬT cho local mode ──────────────────────
// Phát hiện khi triển khai P0 (RB v3): v1 chạy expandHops nhưng kết quả chỉ để
// nạp node rows — láng giềng hop không bao giờ vào danh sách nguồn. P1 đưa
// láng giềng (cites 2 chiều từ seed dense) vào làm DANH SÁCH RRF riêng, xếp
// theo (thứ hạng seed, weight cạnh) — LightRAG local đúng nghĩa (RB 3).
export async function hopNeighborList(
  seedNodes: ScoredNode[],
  opts?: { degreeCap?: number; limit?: number },
): Promise<string[]> {
  if (seedNodes.length === 0) return []
  const degreeCap = opts?.degreeCap ?? 10
  const limit = opts?.limit ?? 24
  const seedIds = new Set(seedNodes.map((s) => s.id))
  const edges = await db.graphEdge.findMany({
    where: { OR: [{ srcId: { in: [...seedIds] } }, { dstId: { in: [...seedIds] } }] },
    orderBy: { weight: "desc" },
    take: 4000,
  })
  // xếp láng giềng theo thứ hạng seed (seed tốt hơn → láng giềng đứng trước)
  const seedRank = new Map(seedNodes.map((s, i) => [s.id, i]))
  const hit = new Map<string, number>() // nodeId → key sort (rank seed tốt → đứng trước)
  edges.forEach((e, idx) => {
    for (const [a, b] of [
      [e.srcId, e.dstId],
      [e.dstId, e.srcId],
    ] as const) {
      if (!seedIds.has(a) || seedIds.has(b)) continue
      const r = seedRank.get(a) ?? 999
      const key = r * 100000 + (edges.length - idx) // weight giảm dần theo idx
      const cur = hit.get(b)
      if (cur === undefined || key < cur) hit.set(b, key)
    }
  })
  const neighborIds = [...hit.entries()].sort((x, y) => x[1] - y[1]).map(([id]) => id).slice(0, limit)
  if (neighborIds.length === 0) return []
  const nodes = await db.graphNode.findMany({
    where: { id: { in: neighborIds }, kind: "paper" },
    select: { id: true, props: true },
  })
  const rankById = new Map(neighborIds.map((id, i) => [id, i]))
  return nodes
    .filter((n) => nodeSourceId(n))
    .sort((a, b) => (rankById.get(a.id) ?? 0) - (rankById.get(b.id) ?? 0))
    .map((n) => nodeSourceId(n)!) // stub đã lọc ở filter trên
}

// ── Global mode (dự báo) — P2 (RB 6): digest domain TRƯỚC, community sau ──
// Digest = tóm tắt bức tranh lớn của lĩnh vực (tầng 2) / toàn cục (tầng 3) —
// câu dự báo cần xu hướng của cả domain chứ không chỉ cộng đồng khớp từ khoá.
// Nguồn lấy từ top cộng đồng của digest (mỗi cộng đồng ≤ 5 paper), sau đó mới
// bổ sung cộng đồng khớp query như cũ. Digest chưa có (đêm đầu) → chỉ community.
async function globalCommunityList(
  query: string,
  opts?: { qv?: number[]; domain?: string | null },
): Promise<string[]> {
  const out: string[] = []
  const seen = new Set<string>()
  const pushPapers = async (keys: string[], perCommunity: number, capTotal: number) => {
    for (const key of keys) {
      const papers = await communityPaperNodes(key, perCommunity)
      for (const p of papers) {
        if (seen.has(p.sourceId)) continue
        seen.add(p.sourceId)
        out.push(p.sourceId)
      }
      if (out.length >= capTotal) return
    }
  }

  // (1) digest — tầng 2 theo domain câu hỏi; không có domain → tầng 3 toàn cục
  try {
    if (opts?.domain) {
      const dg = await db.domainDigest.findUnique({ where: { domain_tier: { domain: opts.domain, tier: 2 } } })
      if (dg) {
        const keys = ((dg.topCommunities as unknown as string[]) ?? []).slice(0, 20)
        await pushPapers(keys, 5, 20)
      }
    } else {
      const dg = await db.domainDigest.findUnique({ where: { domain_tier: { domain: "global", tier: 3 } } })
      if (dg) {
        const keys = ((dg.topCommunities as unknown as string[]) ?? []).slice(0, 20)
        await pushPapers(keys, 5, 20)
      }
    }
  } catch {
    // digest lỗi/không có → vẫn đi tiếp cộng đồng (đúng cascade RB 3)
  }

  // (2) cộng đồng khớp query — như Phase 2, bổ sung SAU digest
  const comms = await globalTopCommunities(query, 2, { qv: opts?.qv })
  for (const c of comms) {
    if (c.score <= 0.02) continue
    const papers = await communityPaperNodes(c.key, 5)
    for (const p of papers) {
      if (seen.has(p.sourceId)) continue
      seen.add(p.sourceId)
      out.push(p.sourceId)
    }
  }
  return out
}

// ── Kết quả retrieval 1 câu hỏi ───────────────────────────────────────────
export type PerQuestionResult = {
  question: string
  qType: QType | null
  firstMode: "local" | "kgpath" | "global"
  firstModeHit: boolean // ≥ 3 nguồn trust ≥ 0.5 ngay mode đầu (RB 8.3 #2)
  cascaded: boolean
  rankedSourceIds: string[] // sau fuse RRF + lọc trust, giảm dần điểm
  scores: number[] // RRF tương ứng
  // RG-2 (24/11) — hyde: danh sách khớp bằng vector TÀI LIỆU GIẢ ĐỊNH (RAGS-02) —
  // rỗng khi câu không có hydeText (chỉ researcher sinh khi grader THIẾU).
  lists: { dense: string[]; neighbors: string[]; lexical: string[]; kgpath: string[]; global: string[]; hyde: string[] }
}

export type RetrieveOutcome = {
  perQuestion: PerQuestionResult[]
  // aggregate sourceId → điểm RRF tốt nhất qua các câu hỏi (post-trust)
  aggregate: Map<string, number>
  nodeIdBySource: Map<string, string>
}

export async function retrieveForQuestions(
  questions: { q: string; type?: unknown; hydeText?: string }[],
  opts?: { domain?: string | null },
): Promise<RetrieveOutcome> {
  const domain = opts?.domain ?? null
  const perQuestion: PerQuestionResult[] = []
  const aggregate = new Map<string, number>()
  const nodeIdBySource = new Map<string, string>()

  for (const rq of questions) {
    const qType = normalizeQType(rq.type)
    const qv = await embedQueryCached(rq.q) // 1 lần embed — dùng cho mọi nhánh

    // (a) dense k=6 — ánh xạ node → sourceId, bỏ stub ngay (RB 4.1)
    const denseNodes = await vectorTopK(rq.q, 6, { kind: "paper", qv })
    const dense: string[] = []
    for (const n of denseNodes) {
      const sid = nodeSourceId(n)
      if (!sid) continue
      dense.push(sid)
      if (!nodeIdBySource.has(sid)) nodeIdBySource.set(sid, n.id)
    }

    // (b) láng giềng 1-hop từ seed dense — sửa F13, danh sách RRF riêng
    const neighbors = await hopNeighborList(denseNodes)
    for (let i = 0; i < neighbors.length; i++) {
      if (!nodeIdBySource.has(neighbors[i])) nodeIdBySource.set(neighbors[i], "")
    }

    // (c) lexical k=20 (danh sách dài hơn dense để RRF có ý nghĩa hợp nhất — RB 4.1)
    const lex = await lexicalRetrieveSources([rq.q], 20, domain ? { domain } : undefined)

    // (c2) RG-2 (RAGS-02 · 24/11) — HYPOTHETICAL DOCUMENT EMBEDDING (HyDE):
    // câu hỏi có hydeText (tài liệu giả định ~120 từ EN do researcher sinh khi
    // grader THIẾU) → embed input_type="passage" (CHI TIẾT QUYẾT ĐỊNH — embedding
    // tài liệu giả định và corpus cùng miền passage, đối xứng phân phối — RAGS-02)
    // → vectorTopK bằng chính vector đó → danh sách hyde tham gia RRF THỨ 6
    // (CỘNG tín hiệu — không thay dense/lex/kgpath).
    let hyde: string[] = []
    if (rq.hydeText) {
      const hv = await embedOne(rq.hydeText, "passage")
      const hydeNodes = await vectorTopK(rq.hydeText, 6, { kind: "paper", qv: hv })
      for (const n of hydeNodes) {
        const sid = nodeSourceId(n)
        if (sid) hyde.push(sid)
      }
    }

    // (d) mode theo type câu hỏi (router mềm RB 3)
    let kgpath: string[] = []
    let globalList: string[] = []
    if (qType === "nhân quả") kgpath = (await kgPathList(rq.q, { qv })).sourceIds
    if (qType === "dự báo") globalList = await globalCommunityList(rq.q, { qv, domain })

    // mode đầu tiên theo type; thiếu type → local (mặc định an toàn)
    const firstMode: PerQuestionResult["firstMode"] = qType === "nhân quả" ? "kgpath" : qType === "dự báo" ? "global" : "local"
    const firstList = firstMode === "kgpath" ? kgpath : firstMode === "global" ? globalList : [...new Set([...dense, ...neighbors])]
    const firstPass = await trustFilterSourceIds(firstList)
    const firstModeHit = [...new Set(firstList)].filter((id) => firstPass.has(id)).length >= 3
    const cascaded = !firstModeHit

    // (e) RRF fuse MỌI danh sách sẵn có (router mềm — mode chính + local vẫn góp phần;
    // RG-2: hyde là danh sách thứ 6 khi có tài liệu giả định)
    const fused = rrfFuse([kgpath, globalList, dense, neighbors, lex.map((h) => h.sourceId), hyde].filter((l) => l.length > 0))
    const ranked = [...fused.entries()].sort((a, b) => b[1] - a[1])
    const trustPass = await trustFilterSourceIds(ranked.map(([id]) => id))
    const kept = ranked.filter(([id]) => trustPass.has(id)).slice(0, 30)

    for (const [sid, score] of kept) {
      if (score > (aggregate.get(sid) ?? 0)) aggregate.set(sid, score)
    }

    perQuestion.push({
      question: rq.q,
      qType,
      firstMode,
      firstModeHit,
      cascaded,
      rankedSourceIds: kept.map(([id]) => id),
      scores: kept.map(([, s]) => Math.round((s + Number.EPSILON) * 10000) / 10000),
      lists: {
        dense,
        neighbors,
        lexical: lex.map((h) => h.sourceId),
        kgpath,
        global: globalList,
        hyde,
      },
    })
  }

  return { perQuestion, aggregate, nodeIdBySource }
}

// ── RB 8.4 — SHADOW V1 (đường cũ thuần, không LLM) ───────────────────────
// Chạy song song khi v2 đang bật: mô phỏng đúng hành vi v1 cho TỪNG câu hỏi
// (vectorTopK k=6 → node → sourceId → lọc trust) — chất liệu so sánh shadow.
export async function shadowV1ForQuestions(
  questions: { q: string; type?: unknown }[],
): Promise<{ question: string; qType: QType | null; rankedSourceIds: string[] }[]> {
  const out: { question: string; qType: QType | null; rankedSourceIds: string[] }[] = []
  for (const rq of questions) {
    const qv = await embedQueryCached(rq.q)
    const nodes = await vectorTopK(rq.q, 6, { kind: "paper", qv })
    const ids: string[] = []
    for (const n of nodes) {
      const sid = nodeSourceId(n)
      if (sid) ids.push(sid)
    }
    const pass = await trustFilterSourceIds(ids)
    out.push({ question: rq.q, qType: normalizeQType(rq.type), rankedSourceIds: ids.filter((id) => pass.has(id)) })
  }
  return out
}

// Ghi log shadow (RB 8.4 — kho lưu RetrievalEval, retention 30 ngày)
export async function logShadow(
  runId: string,
  v2Rows: PerQuestionResult[],
  v1Rows: { question: string; qType: QType | null; rankedSourceIds: string[] }[],
): Promise<number> {
  if (v2Rows.length === 0) return 0
  const rows = [
    ...v2Rows.map((r) => ({
      runId,
      kind: "shadow",
      mode: "v2",
      question: r.question,
      qType: r.qType,
      firstMode: r.firstMode,
      firstModeHit: r.firstModeHit,
      cascaded: r.cascaded,
      rankedSourceIds: r.rankedSourceIds,
      scores: r.scores,
      sourceCount: r.rankedSourceIds.length,
    })),
    ...v1Rows.map((r) => ({
      runId,
      kind: "shadow",
      mode: "v1",
      question: r.question,
      qType: r.qType,
      firstMode: "local",
      firstModeHit: r.rankedSourceIds.length >= 3,
      cascaded: r.rankedSourceIds.length < 3,
      rankedSourceIds: r.rankedSourceIds,
      scores: [] as number[],
      sourceCount: r.rankedSourceIds.length,
    })),
  ]
  await db.retrievalEval.createMany({ data: rows })
  return rows.length
}
