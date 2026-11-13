// GET /api/search?q=... — thử truy vấn 2 tầng (vector top-k) — công cụ chẩn đoán trong Cài đặt
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { vectorTopK } from "@/lib/graph"
import { config } from "@/lib/config"
import type { SearchResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const q = req.nextUrl.searchParams.get("q") || ""
  // FIX rà soát 11/2026: parseInt rác → NaN truyền vào LIMIT pgvector gây throw
  const kRaw = parseInt(req.nextUrl.searchParams.get("k") || "6", 10)
  const k = Math.min(10, Math.max(1, Number.isFinite(kRaw) ? kRaw : 6))
  if (!q.trim()) return Response.json({ error: "Thiếu q" }, { status: 400 })
  try {
    const results = await vectorTopK(q, k)
    const payload: SearchResponse = {
      results: results.map((r) => ({
        label: r.label,
        kind: r.kind,
        score: Math.round(r.score * 1000) / 1000,
        domain: (r.props?.domain as string) ?? null,
      })),
      provider: config.embed.provider,
      model: config.embed.model,
      dim: config.embed.dim,
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
