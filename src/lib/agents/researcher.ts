// AGENT RESEARCHER (BB 5.1) — retrieval nguồn thật 2 tầng LightRAG (BB 21.5):
//  vector top-k (RPC/cosine) → mở rộng 1 hop đồ thị → dàn ý trích dẫn (outline)
// Dữ liệu đọc từ GraphRAG ngay trong DB — KHÔNG bịa nguồn.
// BB 26.1: nguồn lõi quick ≤10 / deep ≤14 (đủ cho khung quick 1.600–2.200 / deep 2.400–3.200 từ).
import { db } from "../db"
import { vectorTopK, expandHops, globalTopCommunities, communityPaperNodes } from "../graph"
import { logAgentRun, llmJson } from "./llm"
import { tierOf } from "../standards"
import { pubYear } from "../utils"

export type RetrievedSource = {
  sourceId: string
  nodeId: string
  title: string
  doi: string | null
  venue: string | null
  // Date khi đọc trực tiếp từ DB; ISO string khi đi qua output JSON của step
  // machine (resume lượt trước) — luôn đọc qua helper pubYear() cho an toàn.
  pubDate: Date | string | null
  abstract: string | null
  trust: number
  score: number
}

export async function collectSources(
  project: {
    id: string
    code: string
    researchQuestions: unknown
    productType?: string
  },
): Promise<RetrievedSource[]> {
  const questions = (project.researchQuestions as { q: string }[]) || []
  const seen = new Map<string, RetrievedSource>()

  for (const rq of questions) {
    // tầng cục bộ LightRAG: vector top-k → mở rộng 1 hop (k=6, hop=1 — BB 22.1)
    const top = await vectorTopK(rq.q, 6, { kind: "paper" })
    const hopIds = await expandHops(top.map((t) => t.id), 1)
    const nodes = await db.graphNode.findMany({
      where: { id: { in: [...hopIds] }, kind: "paper" },
      take: 40,
    })
    const nodeById = new Map(nodes.map((n) => [n.id, n]))
    const topScores = new Map(top.map((t) => [t.id, t.score]))
    for (const t of top) {
      const n = nodeById.get(t.id)
      if (!n) continue
      const sid = (n.props as Record<string, unknown> | null)?.sourceId as string | undefined
      if (!sid) continue // stub node không có nguồn thật
      const src = await db.source.findUnique({ where: { id: sid } })
      if (!src || src.retracted) continue
      if ((src.trustScore ?? 0) < 0.5) continue // min trust 0.5 (BB 22.1)
      const key = src.id
      if (!seen.has(key)) {
        seen.set(key, {
          sourceId: src.id,
          nodeId: n.id,
          title: src.title,
          doi: src.doi,
          venue: src.venue,
          pubDate: src.pubDate,
          abstract: src.abstract,
          trust: src.trustScore ?? 0.5,
          score: topScores.get(t.id) ?? 0.05,
        })
      }
    }
  }
  // GraphRAG global mode (Phase 2): câu hỏi rộng / kho cục bộ còn non → tìm CỘNG ĐỒNG Leiden
  // phù hợp nhất rồi lấy paper lõi của cộng đồng đó — không bị giới hạn ở top-k cục bộ
  if (seen.size < 3) {
    for (const rq of questions) {
      const comms = await globalTopCommunities(rq.q, 2)
      for (const c of comms) {
        if (c.score <= 0.02 || seen.size >= 6) break
        const papers = await communityPaperNodes(c.key, 5)
        for (const p of papers) {
          if (seen.has(p.sourceId)) continue
          const src = await db.source.findUnique({ where: { id: p.sourceId } })
          if (!src || src.retracted) continue
          if ((src.trustScore ?? 0) < 0.5) continue
          seen.set(p.sourceId, {
            sourceId: src.id,
            nodeId: p.nodeId,
            title: src.title,
            doi: src.doi,
            venue: src.venue,
            pubDate: src.pubDate,
            abstract: src.abstract,
            trust: src.trustScore ?? 0.5,
            score: c.score * 0.8, // điểm cộng đồng — hạ nhẹ so với khớp trực tiếp
          })
        }
      }
    }
  }
  const list = [...seen.values()].sort((a, b) => b.trust + b.score - (a.trust + a.score))
  const cap = tierOf(project.productType ?? "quick") === "deep" ? 14 : 10 // BB 26.1: quick ≤10 / deep ≤14 nguồn lõi
  return list.slice(0, cap)
}

export type Outline = {
  thesis: string
  sections: { heading: string; points: string[]; sourceRefs: number[] }[]
}

export async function makeOutline(project: {
  id: string
  code?: string
  researchQuestions: unknown
  productType: string
}, sources: RetrievedSource[], opts?: { questions?: string[] }): Promise<Outline> {
  const sourceList = sources.map((s, i) => `[${i + 1}] ${s.title} (${s.venue || "?"}, ${pubYear(s.pubDate)})${s.doi ? ` doi:${s.doi}` : ""}\n    abstract: ${(s.abstract || "").slice(0, 320)}`).join("\n")
  const tier = tierOf(project.productType)
  const sectionsGuide =
    tier === "deep"
      ? "6–8 sections, mỗi section 300–450 từ"
      : "4–6 sections, mỗi section 250–400 từ"
  // BB 27 — câu hỏi do TB chỉ định (dialog Cài đặt) thì dùng đúng chúng, không dùng charter
  const questions = opts?.questions && opts.questions.length > 0 ? opts.questions : (project.researchQuestions as { q: string }[]) || []
  const out = await llmJson<Outline>({
    projectId: project.id,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là RESEARCHER của The Source. Nhiệm vụ: dựng dàn ý bài viết nghiên cứu POPULAR SCIENCE CHUẨN — mỗi luận điểm gắn nguồn số [n] thật ở trên, không thêm nguồn ngoài. " +
          "DÀN Ý PHẢI CÓ CHIỀU SÂU: (1) thesis trả lời TRỰC TIẾP câu hỏi nghiên cứu, nêu được vấn đề + vì sao quan trọng; " +
          "(2) sections đi theo logic: vấn đề/context → bằng chứng & điểm nhấn chính (phân tích cơ chế vì sao, không liệt kê suông) → điểm bất đồng/tranh luận trong văn liệu → triển vọng + tính ứng dụng + giới hạn; " +
          "(3) mỗi section có 3–5 points, mỗi point là một luận điểm CẦN PHÂN TÍCH (không phải mẩu tin). " +
          `Trả JSON: {"thesis": "luận điểm 1 câu", "sections": [{"heading": "...", "points": ["..."], "sourceRefs": [1,2]}]}. ${sectionsGuide}. HEADING TIẾNG ANH (bài đăng phải thuần EN).`,
      },
      {
        role: "user",
        content:
          `Câu hỏi nghiên cứu: ${JSON.stringify(questions)}\nLoại sản phẩm: ${project.productType}\n\nNguồn đã kiểm (trust ≥ 0.5, không rút hồi):\n${sourceList}`,
      },
    ],
  })
  return out
}

export async function logResearch(projectId: string, summary: string): Promise<string> {
  return logAgentRun({
    agentRole: "researcher",
    action: "collect_and_outline",
    projectId,
    resultSummary: summary,
  })
}
