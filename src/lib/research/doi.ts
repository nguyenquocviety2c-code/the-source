// Citation Checker — kiểm DOI sống + máy dò rút hồi (BB 5 pipeline, 21.1)
//  - DOI liveness: DOI Handle API (doi.org/api/handles) — bài học 22.2 #6: HEAD doi.org bị chặn bot → Handle API
//  - Rút hồi: Crossref "update-to" (type=retraction) — bắt đúng 3/3 bài rút hồi thật trong blueprint
import { config } from "../config"

export type DoiCheck = { alive: boolean; status: "ok" | "dead" | "unknown"; detail?: string }

async function fetchJson(url: string, timeoutMs = 15000): Promise<unknown> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": `TheSource/1.0 (mailto:${config.politeMailto})` },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}

// DOI Handle API: responseCode 1 = sống; transient flaky → retry 1 lần (bài học 22.2 #6)
export async function checkDoiAlive(doi: string): Promise<DoiCheck> {
  const norm = doi.replace(/^https?:\/\/doi\.org\//i, "").trim()
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const json = (await fetchJson(`https://doi.org/api/handles/${encodeURIComponent(norm)}`)) as {
        responseCode?: number
      }
      if (json.responseCode === 1) return { alive: true, status: "ok" }
      return { alive: false, status: "dead", detail: `Handle responseCode ${json.responseCode}` }
    } catch (e) {
      if (attempt === 1) return { alive: false, status: "unknown", detail: (e as Error).message }
      await new Promise((r) => setTimeout(r, 800))
    }
  }
  return { alive: false, status: "unknown" }
}

export type RetractionCheck = { retracted: boolean; source: string; detail?: string }

// Crossref update-to: nhãn "Retraction" của nhà xuất bản
export async function checkRetracted(doi: string): Promise<RetractionCheck> {
  const norm = doi.replace(/^https?:\/\/doi\.org\//i, "").trim()
  try {
    const json = (await fetchJson(
      `https://api.crossref.org/works/${encodeURIComponent(norm)}?mailto=${config.politeMailto}`,
    )) as { message?: { "update-to"?: { type?: string; label?: string }[] } }
    const updates = json.message?.["update-to"] ?? []
    const retraction = updates.find((u) => (u.type || u.label || "").toLowerCase().includes("retract"))
    if (retraction) return { retracted: true, source: "crossref-update-to", detail: retraction.label || retraction.type }
    return { retracted: false, source: "crossref-update-to" }
  } catch (e) {
    return { retracted: false, source: "unavailable", detail: (e as Error).message }
  }
}

export function doiUrl(doi: string | null | undefined): string | null {
  if (!doi) return null
  const norm = doi.replace(/^https?:\/\/doi\.org\//i, "").trim()
  return `https://doi.org/${norm}`
}
