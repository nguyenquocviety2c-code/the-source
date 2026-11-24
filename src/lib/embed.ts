// Embed swap-provider (Blueprint mục 8 — lớp đổi model/nhà cung cấp = biến môi trường)
//  - provider "local": hashing embed giảm dần — thay pgvector+NIM trong sandbox khi chưa có NIM_API_KEY
//  - provider "nim":   NVIDIA NIM API (tương thích OpenAI), bật khi có key — đúng nemotron-3.5-embed-1b
// 1 model duy nhất cho toàn kho ở MVP (chốt 17.1 A1). input_type bắt buộc với NIM (L15).
import { config } from "./config"

export type EmbedInputType = "query" | "passage"

// ── Provider local: hashing bag-of-words + bigrams, xác định (deterministic) ──
function fnv1a(str: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function tokenize(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1)
  const bigrams: string[] = []
  for (let i = 0; i < words.length - 1; i++) bigrams.push(words[i] + "_" + words[i + 1])
  return [...words, ...bigrams]
}

function localEmbed(text: string, dim: number): number[] {
  const counts = new Float64Array(dim)
  for (const tok of tokenize(text)) {
    counts[fnv1a(tok) % dim] += 1
  }
  // sublinear tf + L2 chuẩn hoá
  let norm = 0
  const v = new Float64Array(dim)
  for (let i = 0; i < dim; i++) {
    if (counts[i] > 0) {
      v[i] = 1 + Math.log(counts[i])
      norm += v[i] * v[i]
    }
  }
  norm = Math.sqrt(norm) || 1
  return Array.from(v, (x) => x / norm)
}

// ── Provider NIM (BB 19: batch ≥2 phải BỎ encoding_format; input dài tách lẻ) ──
async function nimEmbed(texts: string[], type: EmbedInputType): Promise<number[][]> {
  const key = config.embed.nimKey!
  const out: number[][] = []
  // NIM dễ 500 khi batch lớn → tách lẻ từng passage (bài học L17 bug #4)
  for (const text of texts) {
    const clipped = text.slice(0, 1000)
    const res = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.embed.model,
        input: [clipped],
        input_type: type,
        truncate: "END",
      }),
    })
    if (!res.ok) throw new Error(`NIM embed HTTP ${res.status}`)
    const json = (await res.json()) as { data: { embedding: number[] }[] }
    out.push(json.data[0].embedding)
  }
  return out
}

// CẢNH BÁO mất key khi provider=nim (bài học 23/11): không khoá → embedTexts im
// lặng sink về local-hash → query sai THẾ HỆ vector với kho NIM, tầng dense âm
// thầm suy sụp (golden v1 69.3% → 1.3%). In đúng 1 lần/lượt process để dev.log
// soi được; guard (protectNimKey) sẽ tự khôi phục key trong 15s.
let nimKeyWarned = false

export async function embedTexts(
  texts: string[],
  type: EmbedInputType = "passage",
): Promise<number[][]> {
  if (config.embed.provider === "nim") {
    if (config.embed.nimKey) return nimEmbed(texts, type)
    if (!nimKeyWarned) {
      nimKeyWarned = true
      console.warn(
        "[embed] EMBED_PROVIDER=nim nhưng thiếu NIM_API_KEY — tạm sink local-hash. " +
          "Nếu kho đang mang vector NIM, tầng dense sai thế hệ (bài học 23/11) — kiểm .env/.env.local + guard.",
      )
    }
  }
  const dim = config.embed.dim
  return texts.map((t) => localEmbed(t, dim))
}

export async function embedOne(text: string, type: EmbedInputType = "passage"): Promise<number[]> {
  return (await embedTexts([text], type))[0]
}

export function serializeEmbed(v: number[]): string {
  return JSON.stringify(v)
}

export function parseEmbed(s: string | null | undefined): number[] | null {
  if (!s) return null
  try {
    const v = JSON.parse(s)
    return Array.isArray(v) ? v : null
  } catch {
    return null
  }
}

export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length)
  let dot = 0,
    na = 0,
    nb = 0
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1)
}
