// LEXICAL RETRIEVAL (BB 33) — tìm nguồn bằng khớp TỪ VỰNG (BM25-lite, thuần code).
// Bối cảnh: sandbox chưa có NIM_API_KEY → embed provider "local-hash" (bag-of-words
// FNV) không mang ngữ nghĩa: cosine câu hỏi↔nguồn gần như nhiễu (đã kiểm chứng:
// câu "banking labor market" không đưa nguồn "labor market dynamics" vào top-5).
// Trước khi có pgvector + NIM thật, enrich dùng tầng này để lục nguồn THEO TỪ
// KHÓA (title + abstract), xác định và không tốn LLM.
import { db } from "./db"

const STOPWORDS = new Set([
  "the", "a", "an", "of", "and", "or", "to", "in", "on", "for", "with", "how", "what",
  "is", "are", "be", "by", "from", "at", "as", "that", "this", "these", "those", "it",
  "its", "into", "about", "between", "across", "using", "use", "used", "based", "study",
  "research", "paper", "toward", "towards", "via", "their", "they", "we", "our", "can",
])

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
}

export type LexicalHit = {
  sourceId: string
  title: string
  doi: string | null
  venue: string | null
  pubDate: Date | null
  abstract: string | null
  trust: number
  score: number
}

/**
 * BM25-lite: điểm khớp từ vựng giữa truy vấn và title+abstract của nguồn.
 * Chấp nhận parameter tiếng Anh (kho nguồn là tiếng Anh). Trả về k nguồn
 * trust ≥ minTrust, chưa bị rút hồi, điểm giảm dần.
 *
 * RB 4.1 (P0) — chống tràn cap (bài học review F3): quét theo ingestedAt GIẢM DẦN
 * (nguồn mới nhất — quan trọng nhất với báo chí — luôn nằm trong cửa sổ quét) +
 * nâng cap quét lên scanCap (mặc định 8000) + lọc được theo domain (qua GraphNode)
 * để hạ khối lượng quét ~4× theo ràng buộc 4 lĩnh vực. P2 sẽ chuyển hẳn sang
 * Postgres FTS (tsvector + GIN) và bỏ quét JS.
 */
export async function lexicalRetrieveSources(
  queries: string[],
  k: number,
  opts?: { minTrust?: number; excludeIds?: Set<string>; domain?: string; scanCap?: number },
): Promise<LexicalHit[]> {
  const minTrust = opts?.minTrust ?? 0.5
  const exclude = opts?.excludeIds ?? new Set<string>()
  const scanCap = Math.max(1, opts?.scanCap ?? 8000)
  const qTokens = new Set(queries.flatMap((q) => tokenize(q)))
  if (qTokens.size === 0) return []

  // lọc domain: nạp sourceId của node paper thuộc domain (nếu caller truyền vào)
  let domainIds: Set<string> | null = null
  if (opts?.domain) {
    const nodes = await db.graphNode.findMany({
      where: { domain: opts.domain, kind: "paper" },
      select: { props: true },
      take: 50000,
    })
    domainIds = new Set(
      nodes
        .map((n) => (n.props as Record<string, unknown> | null)?.sourceId)
        .filter((v): v is string => typeof v === "string"),
    )
    if (domainIds.size === 0) return [] // domain chưa có nguồn — trả rỗng luôn
  }

  const rows = await db.source.findMany({
    where: {
      retracted: false,
      trustScore: { gte: minTrust },
      ...(domainIds ? { id: { in: [...domainIds] } } : {}),
    },
    select: { id: true, title: true, doi: true, venue: true, pubDate: true, abstract: true, trustScore: true },
    orderBy: { ingestedAt: "desc" }, // nguồn mới nhất ưu tiên quét (RB 4.1)
    take: scanCap,
  })

  const hits: LexicalHit[] = []
  for (const s of rows) {
    if (exclude.has(s.id)) continue
    const docTokens = tokenize(`${s.title} ${(s.abstract ?? "").slice(0, 600)}`)
    if (docTokens.length === 0) continue
    const counts = new Map<string, number>()
    for (const t of docTokens) counts.set(t, (counts.get(t) ?? 0) + 1)
    let score = 0
    for (const t of qTokens) {
      const tf = counts.get(t)
      if (!tf) continue
      score += (tf * 2.2) / (tf + 1.2 + 0.75 * (docTokens.length / 220))
    }
    if (score <= 0) continue
    hits.push({
      sourceId: s.id,
      title: s.title,
      doi: s.doi,
      venue: s.venue,
      pubDate: s.pubDate,
      abstract: s.abstract,
      trust: s.trustScore ?? minTrust,
      score: Math.round((score / qTokens.size) * 1000) / 1000, // chuẩn hoá 0..~1
    })
  }
  hits.sort((a, b) => b.score - a.score || b.trust - a.trust)
  return hits.slice(0, k)
}
