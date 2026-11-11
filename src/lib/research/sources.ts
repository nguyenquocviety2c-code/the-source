// Connectors nguồn nghiên cứu (BB 4.1–4.2, mục 7)
// Chuỗi fallback (BB 19): OpenAlex (cần key từ 02/2026 — không key = 429 IP chung)
//   → Semantic Scholar (429 IP chung) → arXiv → Crossref (đang sống trong sandbox)
export type IngestedWork = {
  doi: string | null
  openalexId: string | null
  arxivId: string | null
  s2Id?: string | null
  title: string
  abstract: string | null
  authors: { name: string }[]
  venue: string | null
  pubDate: Date | null
  sourceKind: "paper" | "preprint" | "report" | "dataset"
  references: string[] // id tài liệu được trích — DOI (Crossref) | W-id OpenAlex → nạp cạnh cites miễn phí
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
    references: (w.referenced_works ?? []).map((r) => r.replace("https://openalex.org/", "")).slice(0, 30), // W-id của tài liệu được trích → stub node (BB 21.1 + mở rộng 11/2026)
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

// ── Semantic Scholar (S2) — mạnh CS/ML & khoa học xã hội; miễn key (giới hạn IP dùng chung, đủ cho ~vài chục call/ngày) ──
type S2Paper = {
  paperId?: string
  title?: string
  abstract?: string | null
  year?: number
  publicationDate?: string
  venue?: string | null
  authors?: { name?: string }[]
  externalIds?: { DOI?: string; ArXiv?: string }
  publicationTypes?: string[]
}

export async function s2Search(query: string, rows: number): Promise<IngestedWork[]> {
  const fields = "title,abstract,year,publicationDate,venue,authors,externalIds,publicationTypes"
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${Math.min(rows, 100)}&fields=${fields}`
  const res = await fetchWithRetry(url, { retries: 1 })
  if (!res.ok) throw new Error(`S2 HTTP ${res.status}`)
  const json = (await res.json()) as { data?: S2Paper[] }
  return (json.data ?? [])
    .filter((p) => (p.title ?? "").length > 8)
    .map((p) => ({
      doi: p.externalIds?.DOI || null,
      openalexId: null,
      arxivId: p.externalIds?.ArXiv || null,
      s2Id: p.paperId || null,
      title: p.title || "",
      abstract: p.abstract ? p.abstract.slice(0, 1600) : null,
      authors: (p.authors ?? []).slice(0, 12).map((a) => ({ name: a.name || "" })),
      venue: p.venue || null,
      pubDate: p.publicationDate ? new Date(p.publicationDate) : p.year ? new Date(Date.UTC(p.year, 0, 1)) : null,
      sourceKind: "paper" as const,
      references: [],
      provider: "s2",
    }))
}

// ── Europe PMC — xương sống Khoa học sự sống (journal + preprint bioRxiv/medRxiv qua SRC:PRE); miễn key, public REST ──
type EpmcResult = {
  id?: string
  source?: string // MED = journal, PPR = preprint (bioRxiv/medRxiv)
  title?: string
  abstractText?: string
  authorString?: string
  journalTitle?: string
  pubYear?: string
  firstPublicationDate?: string
  doi?: string
  preprintIdPrefix?: string
}

export async function eupmcSearch(query: string, rows: number, fromYear = 2018): Promise<IngestedWork[]> {
  const url =
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}` +
    `&format=json&resultType=core&pageSize=${Math.min(rows, 100)}&filter=FIRST_PDATE:[${fromYear}-01-01 TO 3000-12-31]`
  const res = await fetchWithRetry(url)
  if (!res.ok) throw new Error(`EuropePMC HTTP ${res.status}`)
  const json = (await res.json()) as { resultList?: { result?: EpmcResult[] } }
  return (json.resultList?.result ?? [])
    .filter((r) => (r.title ?? "").length > 8)
    .map((r) => ({
      doi: r.doi || null,
      openalexId: null,
      arxivId: null,
      title: (r.title || "").replace(/\s+/g, " ").trim(),
      abstract: r.abstractText ? r.abstractText.replace(/<[^>]+>/g, " ").slice(0, 1600) : null,
      authors: (r.authorString || "")
        .split(/,\s*/)
        .slice(0, 12)
        .map((a) => ({ name: a.replace(/\.$/, "").trim() }))
        .filter((a) => a.name),
      venue: r.journalTitle || (r.source === "PPR" ? `${r.preprintIdPrefix || "bioRxiv"} (preprint)` : null),
      pubDate: r.firstPublicationDate ? new Date(r.firstPublicationDate) : r.pubYear ? new Date(Date.UTC(parseInt(r.pubYear, 10), 0, 1)) : null,
      sourceKind: (r.source === "PPR" ? "preprint" : "paper") as "preprint" | "paper",
      references: [],
      provider: "eupmc",
    }))
}

// ── Hugging Face Daily Papers — ML trending mỗi ngày do cộng đồng HF bình chọn; miễn key ──
type HfPaper = {
  paper?: { id?: string; title?: string; summary?: string }
  publishedAt?: string
  upvotes?: number
}

export async function hfDailyPapers(rows = 20): Promise<IngestedWork[]> {
  const res = await fetchWithRetry("https://huggingface.co/api/daily_papers")
  if (!res.ok) throw new Error(`HF HTTP ${res.status}`)
  const json = (await res.json()) as HfPaper[]
  return json
    .slice(0, Math.min(rows, 30))
    .filter((p) => (p.paper?.title ?? "").length > 8)
    .map((p) => ({
      doi: null,
      openalexId: null,
      arxivId: p.paper?.id || null, // HF daily paper id = arXiv id
      title: (p.paper?.title || "").replace(/\s+/g, " ").trim(),
      abstract: p.paper?.summary ? p.paper.summary.slice(0, 1600) : null,
      authors: [],
      venue: "Hugging Face Papers",
      pubDate: p.publishedAt ? new Date(p.publishedAt) : null,
      sourceKind: "preprint" as const,
      references: [],
      provider: "hf",
    }))
}

export type WorkProvider = "openalex" | "crossref" | "arxiv" | "s2" | "eupmc" | "hf"

// Chuỗi fallback theo lĩnh vực (BB 19 + mở rộng 11/2026):
//  life    → OpenAlex → EuropePMC → Crossref
//  formal  → OpenAlex → S2 → arXiv
//  social  → OpenAlex → S2 → Crossref
//  applied → OpenAlex → S2 → Crossref
//  provider ưu tiên (IngestionQuery.source) được thử TRƯỚC xương sống OpenAlex
export async function searchWorks(
  query: string,
  rows: number,
  opts?: { provider?: string; domain?: string },
): Promise<{ works: IngestedWork[]; provider: string; note?: string }> {
  const domain = opts?.domain ?? ""
  const preferred = opts?.provider && opts.provider !== "auto" && opts.provider !== "" ? opts.provider : null

  // Truy vấn đặc biệt: HF daily papers (không theo query text — lấy trending hôm nay)
  if (preferred === "hf" || query === "__daily__") {
    return { works: await hfDailyPapers(rows), provider: "hf" }
  }

  const chain: { id: string; fn: () => Promise<IngestedWork[]> }[] = []
  if (preferred === "s2") chain.push({ id: "s2", fn: () => s2Search(query, rows) })
  if (preferred === "eupmc") chain.push({ id: "eupmc", fn: () => eupmcSearch(query, rows) })
  if (preferred === "arxiv") chain.push({ id: "arxiv", fn: () => arxivSearch(query, rows) })
  if (config.openalexKey) chain.push({ id: "openalex", fn: () => openalexSearch(query, rows) })
  if (!preferred && domain === "life") chain.push({ id: "eupmc", fn: () => eupmcSearch(query, rows) })
  if (!preferred && ["formal", "social", "applied"].includes(domain)) chain.push({ id: "s2", fn: () => s2Search(query, rows) })
  chain.push({ id: "crossref", fn: () => crossrefSearch(query, rows) })
  chain.push({ id: "arxiv", fn: () => arxivSearch(query, rows) })

  const notes: string[] = []
  for (let i = 0; i < chain.length; i++) {
    const { id, fn } = chain[i]
    try {
      const works = await fn()
      if (works.length === 0 && i < chain.length - 1) {
        notes.push(`${id}: 0 kết quả`)
        continue
      }
      return { works, provider: id, note: notes.length ? notes.join("; ") : undefined }
    } catch (e) {
      notes.push(`${id}: ${(e as Error).message}`)
    }
  }
  throw new Error(`Tất cả provider lỗi — ${notes.join("; ")}`)
}
