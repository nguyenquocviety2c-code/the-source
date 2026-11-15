// DOMAIN DIGEST (P2 · RB 6 — mini-RAPTOR 2 tầng trên cộng đồng Leiden, 11/2026)
//
// Đêm CONSOLIDATE, sau bước detectCommunities:
//   Tầng 1 (đã có từ Phase 2): tóm tắt từng cộng đồng — GraphCommunity.
//   Tầng 2 (mới): mỗi domain gom top ≤ 20 cộng đồng (memberCount giảm dần) →
//     1 tóm tắt domain ĐỊNH HƯỚNG DỰ BÁO (4 call/đêm).
//   Tầng 3 (mới, tuỳ chọn): 4 digest domain → 1 tóm tắt toàn cục (1 call) —
//     domain="global", topCommunities = top 5 cộng đồng/domain.
// Tổng ≤ 5 LLM call/đêm — KHÔNG tính budget project (hệ thống), đếm riêng vào
// output JobStep (RB 6). Embed digest bằng NIM (API embed rẻ, không phải LLM call).
// Mode `dự báo` của router truy vấn digest domain trước, community sau (RB 3).
//
// Chống vỡ token (RB 9.4): mỗi digest chỉ nhận tối đa 20 cộng đồng × (topLabels
// + 200 ký tự tóm tắt). Lỗi 1 domain không kéo chết các domain còn lại.
import { db } from "./db"
import { embedOne, serializeEmbed } from "./embed"
import { logAgentRun } from "./agents/llm"

export const DIGEST_DOMAINS = ["formal", "life", "social", "applied"] as const
const TOP_COMMUNITIES = 20 // RB 6 — cap đầu vào mỗi digest
const SUMMARY_CHARS = 200 // RB 9.4 — 200 ký tự tóm tắt/cộng đồng

export type DigestResult = {
  domain: string
  tier: 2 | 3
  ok: boolean
  communities: number
  summaryChars: number
  error?: string
}

type CommunityRow = { communityKey: string; label: string; summary: string; memberCount: number; topLabels: unknown }

async function digestOneDomain(domain: string): Promise<DigestResult> {
  const comms: CommunityRow[] = await db.graphCommunity.findMany({
    where: { scopeKey: `domain:${domain}` },
    orderBy: { memberCount: "desc" },
    take: TOP_COMMUNITIES,
  })
  if (comms.length === 0) {
    return { domain, tier: 2, ok: false, communities: 0, summaryChars: 0, error: "chưa có cộng đồng nào" }
  }
  // vật liệu thô — cap chống vỡ token (RB 9.4)
  const material = comms
    .map((c) => {
      const labels = ((c.topLabels as unknown as string[]) ?? []).slice(0, 6).join(", ")
      return `- Cộng đồng "${c.label}" (${c.memberCount} node): ${labels} — ${c.summary.slice(0, SUMMARY_CHARS)}`
    })
    .join("\n")

  const { llmJson } = await import("./agents/llm")
  const out = await llmJson<{ summary?: string }>({
    projectId: null, // hệ thống — không tính budget project (RB 6)
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là CONSOLIDATOR của The Source. Từ danh sách CỘNG ĐỒNG nghiên cứu của một lĩnh vực, " +
          "viết TÓM TẮT ĐỊNH HƯỚNG DỰ BÁO cho lĩnh vực đó (~200–300 từ, tiếng Việt): (1) các dòng chủ đề lớn " +
          "đang hình thành; (2) xu hướng nổi bật trong văn liệu gần đây; (3) khoảng trống / hướng nghiên cứu " +
          "đáng chú ý tiếp theo. CHỈ dựa trên dữ liệu đưa vào — không bịa, không thêm số liệu. " +
          'Trả JSON: {"summary": "..."}.',
      },
      {
        role: "user",
        content: `Lĩnh vực: ${domain}\n\nCác cộng đồng (giảm dần theo quy mô):\n${material}`,
      },
    ],
  })
  const summary = (out.summary ?? "").trim()
  if (summary.length < 80) throw new Error("digest quá ngắn — coi như lỗi")

  const embed = serializeEmbed(await embedOne(summary, "passage"))
  await db.domainDigest.upsert({
    where: { domain_tier: { domain, tier: 2 } },
    create: {
      domain,
      tier: 2,
      summary,
      topCommunities: comms.map((c) => c.communityKey),
      communityCount: comms.length,
      embed,
    },
    update: { summary, topCommunities: comms.map((c) => c.communityKey), communityCount: comms.length, embed, computedAt: new Date() },
  })
  return { domain, tier: 2, ok: true, communities: comms.length, summaryChars: summary.length }
}

async function digestGlobal(domainSummaries: { domain: string; summary: string }[]): Promise<DigestResult> {
  if (domainSummaries.length < 2) {
    return { domain: "global", tier: 3, ok: false, communities: 0, summaryChars: 0, error: "cần ≥ 2 digest domain" }
  }
  const material = domainSummaries.map((d) => `## ${d.domain}\n${d.summary.slice(0, 700)}`).join("\n\n")
  const { llmJson } = await import("./agents/llm")
  const out = await llmJson<{ summary?: string }>({
    projectId: null,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là CONSOLIDATOR của The Source. Từ các tóm tắt theo lĩnh vực dưới đây, viết TÓM TẮT TOÀN CỤC " +
          "về bức tranh nghiên cứu (~150–250 từ, tiếng Việt): chủ đề xuyên lĩnh vực, giao điểm đáng chú ý, " +
          "và 3 hướng đi dự báo cho toàn hệ nghiên cứu. CHỈ dựa trên dữ liệu đưa vào. " +
          'Trả JSON: {"summary": "..."}.',
      },
      { role: "user", content: material },
    ],
  })
  const summary = (out.summary ?? "").trim()
  if (summary.length < 80) throw new Error("digest toàn cục quá ngắn")

  // topCommunities của tầng 3 = top 5 cộng đồng mỗi domain (pool nguồn dự phòng
  // cho câu dự báo KHÔNG gắn domain)
  const keys: string[] = []
  for (const d of DIGEST_DOMAINS) {
    const comms = await db.graphCommunity.findMany({
      where: { scopeKey: `domain:${d}` },
      orderBy: { memberCount: "desc" },
      take: 5,
      select: { communityKey: true },
    })
    keys.push(...comms.map((c) => c.communityKey))
  }
  const embed = serializeEmbed(await embedOne(summary, "passage"))
  await db.domainDigest.upsert({
    where: { domain_tier: { domain: "global", tier: 3 } },
    create: { domain: "global", tier: 3, summary, topCommunities: keys, communityCount: keys.length, embed },
    update: { summary, topCommunities: keys, communityCount: keys.length, embed, computedAt: new Date() },
  })
  return { domain: "global", tier: 3, ok: true, communities: keys.length, summaryChars: summary.length }
}

/**
 * Chạy toàn bộ chuỗi digest 2 tầng. Trả kết quả từng domain + tổng số LLM call
 * (mục tiêu ≤ 5/đêm — RB 6). Lỗi từng phần được nuốt và ghi vào kết quả —
 * bước CONSOLIDATE không bao giờ chết vì digest.
 */
export async function computeDomainDigests(): Promise<{ llmCalls: number; results: DigestResult[] }> {
  const results: DigestResult[] = []
  let llmCalls = 0
  const domainSummaries: { domain: string; summary: string }[] = []

  for (const domain of DIGEST_DOMAINS) {
    try {
      const r = await digestOneDomain(domain)
      results.push(r)
      if (r.ok) {
        llmCalls++
        const row = await db.domainDigest.findUnique({ where: { domain_tier: { domain, tier: 2 } }, select: { summary: true } })
        if (row) domainSummaries.push({ domain, summary: row.summary })
      }
    } catch (e) {
      results.push({ domain, tier: 2, ok: false, communities: 0, summaryChars: 0, error: (e as Error).message.slice(0, 120) })
    }
  }

  try {
    const g = await digestGlobal(domainSummaries)
    results.push(g)
    if (g.ok) llmCalls++
  } catch (e) {
    results.push({ domain: "global", tier: 3, ok: false, communities: 0, summaryChars: 0, error: (e as Error).message.slice(0, 120) })
  }

  try {
    await logAgentRun({
      agentRole: "consolidator",
      action: "domain_digest",
      resultSummary: `Digest 2 tầng: ${results.filter((r) => r.ok).length}/${results.length} thành công · ${llmCalls} LLM call`,
      lessons: { llmCalls, results },
    })
  } catch {
    // log không bao giờ làm chết chuỗi
  }
  return { llmCalls, results }
}
