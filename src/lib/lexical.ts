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

// ── P2 (RB 4.1b/9.7) — Postgres FTS fast-path: tsvector GENERATED + GIN ──
// Cột "fts" dựng bằng scripts/pgvector-upgrade.ts (phần B). Khi sẵn sàng:
// truy vấn chạy ngay trong Postgres (ts_rank + GIN) thay vì quét JS O(N) —
// hết nỗi tràn cap scanCap khi kho lớn (RB 9.7). Giữ NGỮ NGHĨA BM25-lite cũ:
// OR các term (mỗi term khớp cộng điểm) — dùng to_tsquery('t1 | t2 | ...')
// từ chính hàm tokenize() (câu tiếng Việt vẫn khớp thuật ngữ Anh lẫn trong câu).
// Fallback JS khi: chưa dựng cột fts, nhiều query cùng lúc, hoặc lỗi SQL.
let ftsState: "on" | "off" = "off"
let ftsCheckedAt = 0

export async function ftsReady(): Promise<boolean> {
  if (ftsState === "on") return true
  if (Date.now() - ftsCheckedAt < 60_000) return false // dò lại nhiều nhất 1 phút/lần
  ftsCheckedAt = Date.now()
  try {
    const rows = await db.$queryRaw<{ has: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'Source' AND column_name = 'fts'
      ) AS has`
    if (rows[0]?.has) {
      ftsState = "on"
      return true
    }
  } catch {
    // chưa nâng cấp / SQLite dev — bỏ qua
  }
  return false
}

async function lexicalFts(
  query: string,
  k: number,
  opts: { minTrust: number; exclude: Set<string>; domain: string | null },
): Promise<LexicalHit[]> {
  const terms = [...new Set(tokenize(query))].slice(0, 24)
  if (terms.length === 0) return []
  const tsq = terms.join(" | ") // OR — giữ hành vi cộng điểm từng term như BM25-lite
  const domain = opts.domain
  const rows = await db.$queryRaw<
    {
      id: string
      title: string
      doi: string | null
      venue: string | null
      pubDate: Date | null
      abstract: string | null
      trustScore: number | null
      score: number
    }[]
  >`
    SELECT s.id, s.title, s.doi, s.venue, s."pubDate", s.abstract, s."trustScore",
           ts_rank(s."fts", to_tsquery('english', ${tsq})) AS score
    FROM "Source" s
    WHERE s."fts" @@ to_tsquery('english', ${tsq})
      AND s.retracted = false
      AND s."trustScore" >= ${opts.minTrust}
      AND (${domain}::text IS NULL OR s.id IN (
        SELECT n.props->>'sourceId' FROM "GraphNode" n
        WHERE n.domain = ${domain} AND n.kind = 'paper' AND n.props->>'sourceId' IS NOT NULL
      ))
    ORDER BY score DESC, s."trustScore" DESC, s."ingestedAt" DESC
    LIMIT ${Math.max(k, 40)}`
  // chuẩn hoá thang điểm về 0..~1 như JS path (score đầu = 1) + lọc exclude
  const hits: LexicalHit[] = []
  const max = rows.length > 0 ? rows[0].score : 1
  for (const r of rows) {
    if (opts.exclude.has(r.id)) continue
    hits.push({
      sourceId: r.id,
      title: r.title,
      doi: r.doi,
      venue: r.venue,
      pubDate: r.pubDate,
      abstract: r.abstract,
      trust: r.trustScore ?? opts.minTrust,
      score: Math.round((r.score / (max || 1)) * 1000) / 1000,
    })
  }
  return hits.slice(0, k)
}

/**
 * BM25-lite: điểm khớp từ vựng giữa truy vấn và title+abstract của nguồn.
 * Chấp nhận parameter tiếng Anh (kho nguồn là tiếng Anh). Trả về k nguồn
 * trust ≥ minTrust, chưa bị rút hồi, điểm giảm dần.
 *
 * RB 4.1 (P0) — chống tràn cap (bài học review F3): quét theo ingestedAt GIẢM DẦN
 * (nguồn mới nhất — quan trọng nhất với báo chí — luôn nằm trong cửa sổ quét) +
 * nâng cap quét lên scanCap (mặc định 8000) + lọc được theo domain (qua GraphNode)
 * để hạ khối lượng quét ~4× theo ràng buộc 4 lĩnh vực.
 * P2 (RB 4.1b/9.7) — có cột fts (tsvector + GIN) thì truy vấn đơn đi đường
 * Postgres FTS ở lexicalFts bên trên; phần JS dưới chỉ còn là fallback (đa câu
 * hỏi / chưa dựng cột) — sẽ rút gọn khi kho vượt nửa vạn nguồn.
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

  // P2 fast-path — Postgres FTS cho truy vấn đơn (researcher/eval luôn 1 câu/lượt;
  // enricher gộp nhiều câu → đi đường JS quét chung dưới). Lỗi SQL → fallback JS.
  if (queries.length === 1 && (await ftsReady())) {
    try {
      return await lexicalFts(queries[0], k, {
        minTrust,
        exclude,
        domain: opts?.domain ?? null,
      })
    } catch {
      // cast/lỗi tạm → rơi về quét JS bên dưới (không chết retrieval)
    }
  }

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
