// AGENT SCOUT (BB 5.1, cron 06:00) — đào đề tài theo 4 khối + trend từ nguồn
// → đề xuất charter vào Cổng 1 (Hàng chờ duyệt), TB quyết định
import { db } from "../db"
import { llmJson, logAgentRun } from "./llm"
import { uuidv4 } from "../ids"
import { pubYear } from "../utils"


export type CharterProposal = {
  code: string
  title: string
  domain: string
  charterNote: string
  researchQuestions: { q: string; type: string }[]
  scopeIn: string
  scopeOut: string
  keywords: string[]
  productType: "quick" | "deep" | "series" | "book_chapter"
  seedSources: { title: string; doi: string | null; why: string }[]
  milestones: { name: string; target: string; done: boolean }[]
}

export async function proposeCharters(opts?: { count?: number }): Promise<{ proposals: CharterProposal[]; runId: string }> {
  // trend: nguồn mới nổi, trust cao
  const recent = await db.source.findMany({
    where: { trustScore: { gte: 0.6 }, retracted: false },
    orderBy: { pubDate: "desc" },
    take: 24,
    select: { title: true, venue: true, pubDate: true, doi: true, abstract: true, sourceKind: true },
  })
  const existing = await db.project.findMany({ select: { code: true, title: true } })

  const now = new Date()
  const mm = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`

  const trendList = recent
    .map((s) => `- [${s.sourceKind}] ${s.title} (${s.venue || "không rõ tạp chí"}, ${pubYear(s.pubDate)}${s.doi ? `, doi:${s.doi}` : ""})`)
    .join("\n")

  const out = await llmJson<Record<string, unknown>>({
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là SCOUT của 'The Source' — viện nghiên cứu một người chuyên niche ML × Xã hội (AI ethics, AI & thị trường lao động, computational social science). " +
          "Nhiệm vụ: đọc danh sách nguồn mới nổi dưới đây và đề xuất charter nghiên cứu NHỎ, có thể kiểm chứng, giá trị thực nghiệm cao. " +
          "CÂU HỎI NGHIÊN CỨU PHẢI SÂU (BB 26.1): hỏi 'vì sao / cơ chế nào / điều gì xảy ra nếu / điều kiện nào', KHÔNG hỏi yes/no, KHÔNG hỏi mô tả suông — mỗi câu hỏi phải mở ra ít nhất 1 hướng khai thác kiểm chứng được. " +
          "Trả về JSON đúng schema sau (camelCase CHÍNH XÁC từng trường):\n" +
          '{"propositions":[{"code":"LABOR-2026-11","title":"tiêu đề tiếng Việt","domain":"social|formal|applied|life","charterNote":"lý do chọn + trend nào trong danh sách",' +
          '"researchQuestions":[{"q":"câu hỏi nghiên cứu","type":"mô tả|nhân quả|dự báo"}],"scopeIn":"phạm vi trong","scopeOut":"ngoài phạm vi",' +
          '"keywords":["k1","k2"],"productType":"quick","seedSources":[{"title":"tên nguồn từ danh sách","doi":"DOI thật trong danh sách","why":"vì sao chọn"}],' +
          '"milestones":[{"name":"mốc","target":"T+1 tuần","done":false}]}]}\n' +
          "Chú ý: code = TIỀN TỐ-YYYY-MM, tiền tố ∈ {CSS, FAIR, CAUSAL, LABOR, AUDIT, PRIV, EDU, HEALTH}; 1–3 researchQuestions (mỗi câu 1 hướng khai thác riêng); 3–5 seedSources với DOI thật TỪ DANH SÁCH (không bịa DOI, nếu không thấy nguồn hợp → mảng rỗng); keywords 4–8 từ; milestones 3–4 mốc theo tuần; KHÔNG trùng chủ đề các đề tài đã có.",
      },
      {
        role: "user",
        content:
          `Danh sách nguồn mới nổi (trust ≥ 0.6):\n${trendList}\n\nCác đề tài đã có (tránh trùng):\n${existing.map((p) => `${p.code} — ${p.title || "(charter)"}`).join("\n") || "(chưa có)"}\n\nTháng hiện tại: ${mm}. Đề xuất ${opts?.count ?? 2} charter.`,
      },
    ],
  })

  // normalize khoan dung: nhận cả propositions/proposals + camel/snake_case (GLM hay trả snake_case)
  // GLM có thể trả mảng trần thay vì {"propositions": [...]} — khoan dung cả hai
  const rawSource = Array.isArray(out) ? out : ((out.proposals ?? out.propositions ?? []) as unknown)
  const rawList = (Array.isArray(rawSource) ? rawSource : []).slice(0, opts?.count ?? 2) as Record<string, unknown>[]
  const DOMAIN_BY_PREFIX: Record<string, string> = {
    CSS: "social", FAIR: "social", CAUSAL: "formal", LABOR: "social", AUDIT: "applied", PRIV: "applied", EDU: "applied", HEALTH: "life",
  }
  const proposals: CharterProposal[] = rawList.map((p) => {
    const code = String(p.code ?? "").toUpperCase()
    const domainRaw = String(p.domain ?? "").toLowerCase()
    const domain =
      ["formal", "life", "social", "applied"].find((d) => domainRaw.includes(d)) ??
      DOMAIN_BY_PREFIX[code.split("-")[0]] ??
      "social"
    const rq = (p.researchQuestions ?? p.research_questions) as { q?: string; question?: string; type?: string }[] | undefined
    const seed = (p.seedSources ?? p.seed_sources) as Record<string, unknown>[] | undefined
    const ms = (p.milestones ?? []) as Record<string, unknown>[]
    return {
      code,
      title: String(p.title ?? ""),
      domain,
      charterNote: String(p.charterNote ?? p.charter_note ?? ""),
      researchQuestions: (rq ?? []).map((r) => ({ q: String(r.q ?? r.question ?? ""), type: String(r.type ?? "mô tả") })).filter((r) => r.q),
      scopeIn: String(p.scopeIn ?? p.scope_in ?? ""),
      scopeOut: String(p.scopeOut ?? p.scope_out ?? ""),
      keywords: ((p.keywords ?? []) as unknown[]).map(String),
      productType: String(p.productType ?? p.product_type ?? "quick") as CharterProposal["productType"],
      seedSources: (seed ?? []).map((s) => ({ title: String(s.title ?? ""), doi: s.doi ? String(s.doi) : null, why: String(s.why ?? "") })).filter((s) => s.title),
      milestones: (Array.isArray(ms) ? ms : []).map((m) => ({ name: String(m.name ?? ""), target: String(m.target ?? ""), done: false })).filter((m) => m.name),
    }
  })
  const valid = proposals.filter((p) => p.code && p.title && p.researchQuestions.length >= 1 && p.scopeIn && p.scopeOut)

  const runId = await logAgentRun({
    agentRole: "scout",
    action: "propose_charters",
    resultSummary: `Đề xuất ${valid.length} charter: ${valid.map((p) => p.code).join(", ")}`,
    lessons: { trendSample: recent.slice(0, 5).map((s) => s.title) },
  })
  return { proposals: valid, runId }
}

export async function insertCharters(proposals: CharterProposal[], runId: string): Promise<string[]> {
  const ids: string[] = []
  for (const p of proposals) {
    const exists = await db.project.findUnique({ where: { code: p.code } })
    if (exists) continue // idempotent theo code
    const project = await db.project.create({
      data: {
        id: uuidv4(),
        code: p.code,
        title: p.title,
        researchQuestions: p.researchQuestions,
        scopeIn: p.scopeIn,
        scopeOut: p.scopeOut,
        keywords: p.keywords,
        productType: p.productType,
        seedSources: p.seedSources,
        milestones: p.milestones,
        llmBudget: 40,
        status: "pending_gate1",
        domain: p.domain,
        charterNote: p.charterNote,
      },
    })
    await db.gateDecision.create({
      data: { id: uuidv4(), gate: 1, entityId: project.id, decision: "pending", note: `Đề xuất bởi Scout run ${runId.slice(0, 8)}` },
    })
    ids.push(project.id)
  }
  return ids
}
