// Connectors nguồn nghiên cứu (BB 4.1–4.2, mục 7)
// Chuỗi fallback (BB 19): OpenAlex (cần key từ 02/2026 — không key = 429 IP chung)
//   → Semantic Scholar (429 IP chung) → arXiv → Crossref (đang sống trong sandbox)
export type IngestedWork = {
  doi: string | null
  openalexId: string | null
  arxivId: string | null
  title: string
  abstract: string | null
  authors: { name: string }[]
  venue: string | null
  pubDate: Date | null
  sourceKind: "paper" | "preprint" | "report" | "dataset"
  references: string[] // DOI của tài liệu được trích — nạp cạnh cites miễn phí
  provider: string
}

import { config } from "../config"

const UA = `TheSource/1.0 (mailto:${config.politeMailto})`

async function fetchWithRetry(url: string, opts: { timeoutMs?: number; retries?: number } = {}): Promise<Response> {
  const { timeoutMs = 20000, retries = 2 } = opts
  let lastErr: Error = new Error("no attempt")
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": UA } })
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`)
      return res
    } catch (e) {
      lastErr = e as Error
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)) // backoff luỹ thừa (21.3 #5)
    } finally {
      clearTimeout(t)
    }
  }
  throw lastErr
}

// ── Crossref (đang sống trong sandbox) ──
type CrItem = {
  DOI: string
  title?: string[]
  author?: { given?: string; family?: string; name?: string }[]
  "container-title"?: string[]
  issued?: { "date-parts"?: number[][] }
  type?: string
  abstract?: string
  reference?: { DOI?: string }[]
  "is-referenced-by-count"?: number
}

function cleanHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export async function crossrefSearch(query: string, rows: number, fromYear = 2018): Promise<IngestedWork[]> {
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&filter=from-pub-date:${fromYear}-01-01,type:journal-article&rows=${rows}&select=DOI,title,author,container-title,issued,type,abstract,reference,is-referenced-by-count&mailto=${config.politeMailto}`
  const res = await fetchWithRetry(url)
  if (!res.ok) throw new Error(`Crossref HTTP ${res.status}`)
  const json = (await res.json()) as { message?: { items?: CrItem[] } }
  const items = json.message?.items ?? []
  return items
    .filter((it) => (it.title?.[0] ?? "").length > 8)
    .map((it) => {
      const parts = it.issued?.["date-parts"]?.[0] ?? []
      const date = parts.length >= 1 ? new Date(Date.UTC(parts[0], Math.max(0, (parts[1] ?? 1) - 1), parts[2] ?? 1)) : null
      return {
        doi: it.DOI,
        openalexId: null,
        arxivId: null,
        title: cleanHtml(it.title?.[0] ?? ""),
        abstract: it.abstract ? cleanHtml(it.abstract).slice(0, 1600) : null,
        authors: (it.author ?? []).slice(0, 12).map((a) => ({ name: a.name || [a.given, a.family].filter(Boolean).join(" ") })),
        venue: it["container-title"]?.[0] || null,
        pubDate: date,
        sourceKind: "paper" as const,
        references: (it.reference ?? []).map((r) => r.DOI).filter((d): d is string => !!d).slice(0, 30), // cap 30/nguồn (BB 21.1)
        provider: "crossref",
      }
    })
}

// ── OpenAlex (xương sống — cần OPENALEX_API_KEY từ 02/2026; không key → 429 IP dùng chung) ──
type OaWork = {
  id?: string
  doi?: string | null
  title?: string
  publication_date?: string | null
  type?: string
  authorships?: { author?: { display_name?: string } }[]
  primary_location?: { source?: { display_name?: string } }
  abstract_inverted_index?: Record<string, number[]>
  referenced_works?: string[]
  ids?: { arxiv?: string | null }
}

function oaAbstract(inv?: Record<string, number[]>): string | null {
  if (!inv) return null
  const positions: { i: number; w: string }[] = []
  for (const [word, idx] of Object.entries(inv)) for (const i of idx) positions.push({ i, w: word })
  positions.sort((a, b) => a.i - b.i)
  return positions.map((p) => p.w).join(" ").slice(0, 1600) || null
}

export async function openalexSearch(query: string, rows: number, fromYear = 2018): Promise<IngestedWork[]> {
  const key = config.openalexKey
  if (!key) throw new Error("OPENALEX_API_KEY chưa cấu hình — IP dùng chung đã cạn credit (BB 18.1)")
  // key premium đi qua param api_key (BB 18.1) + mailto pool lịch sự
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=from_publication_date:${fromYear}-01-01&per-page=${rows}&mailto=${config.politeMailto}&api_key=${key}`
  const res = await fetchWithRetry(url, { retries: 1 })
  if (res.status === 403 || res.status === 429) throw new Error("OpenAlex 429 — cần API key")
  if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`)
  const json = (await res.json()) as { results?: OaWork[] }
  return (json.results ?? []).map((w) => ({
    doi: w.doi ? w.doi.replace("https://doi.org/", "") : null,
    openalexId: (w.id || "").replace("https://openalex.org/", "") || null,
    arxivId: w.ids?.arxiv || null,
    title: w.title || "",
    abstract: oaAbstract(w.abstract_inverted_index),
    authors: (w.authorships ?? []).slice(0, 12).map((a) => ({ name: a.author?.display_name || "" })),
    venue: w.primary_location?.source?.display_name || null,
    pubDate: w.publication_date ? new Date(w.publication_date) : null,
    sourceKind: (w.type === "preprint" ? "preprint" : "paper") as "paper" | "preprint",
    references: [], // referenced_works là W-id — cần map sang node stub (BB 21.1)
    provider: "openalex",
  }))
}

// ── arXiv (preprint, không key) ──
export async function arxivSearch(query: string, rows: number): Promise<IngestedWork[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${rows}&sortBy=submittedDate&sortOrder=descending`
  const res = await fetchWithRetry(url)
  if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`)
  const xml = await res.text()
  const entries = xml.split("<entry>").slice(1)
  return entries.map((e) => {
    const pick = (tag: string) => {
      const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
      return m ? m[1].trim() : null
    }
    const idUrl = pick("id") || ""
    const arxivId = idUrl.split("/abs/")[1] || null
    const published = pick("published")
    return {
      doi: pick("arxiv:doi") || null,
      openalexId: null,
      arxivId,
      title: (pick("title") || "").replace(/\s+/g, " "),
      abstract: (pick("summary") || "").replace(/\s+/g, " ").slice(0, 1600),
      authors: [...e.matchAll(/<name>([^<]+)<\/name>/g)].slice(0, 12).map((m) => ({ name: m[1] })),
      venue: "arXiv",
      pubDate: published ? new Date(published) : null,
      sourceKind: "preprint" as const,
      references: [],
      provider: "arxiv",
    }
  })
}

// Chuỗi fallback: OpenAlex → Crossref → arXiv (BB 19)
export async function searchWorks(query: string, rows: number): Promise<{ works: IngestedWork[]; provider: string; note?: string }> {
  try {
    if (config.openalexKey) {
      const works = await openalexSearch(query, rows)
      return { works, provider: "openalex" }
    }
    return { works: await crossrefSearch(query, rows), provider: "crossref", note: "OpenAlex chờ OPENALEX_API_KEY (IP dùng chung cạn credit — BB 18.1)" }
  } catch (e) {
    try {
      return { works: await crossrefSearch(query, rows), provider: "crossref", note: `OpenAlex lỗi: ${(e as Error).message}` }
    } catch (e2) {
      const works = await arxivSearch(query, rows)
      return { works, provider: "arxiv", note: `Crossref lỗi: ${(e2 as Error).message}` }
    }
  }
}
