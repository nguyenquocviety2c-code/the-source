// NIM RERANKING (RG-4 · 05/12 — TB duyệt tích hợp NeMo Retriever rerank) —
// cross-encoder xếp hạng nguồn ở TIER 3 của retrieval v2.
// Endpoint KHÁC họ embeddings: /v1/retrieval/{model}/reranking trên
// ai.api.nvidia.com (probe 05/12: gateway NIM nhận biết đúng route này — trả
// JSON 404 "Function …: Not found for account" khi account chưa được cấp hàm).
// Caller (researcher.rerankCandidates) chịu trách nhiệm thoái hoá êm khi endpoint
// chưa cấp quyền: bắt lỗi → rơi về đường GLM listwise cũ → RRF. KHÔNG ném chết pha.
import { config } from "./config"

export type NimRerankResult = { index: number; score: number } // score chuẩn hoá 0..1

// squash logit (thang trôi vô hạn) về 0..1
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))

/**
 * 1 câu truy vấn × N tài liệu → điểm liên quan từng tài liệu (0..1).
 * Response theo đặc tả NIM reranking: {"results":[{"index":i,"logit":l,
 * "relevance_score":s}]} — parser DEFENSIVE vì endpoint hiện chưa được cấp
 * quyền cho account (chưa có bản 200 thật để đối chiếu): chấp nhận cả tên
 * score/relevance_score; chỉ có logit thì squash sigmoid; bỏ qua item lỗi shape.
 * Tài liệu truncate trong researcher (~200 ký tự abstract) nên an toàn cửa sổ.
 */
export async function nimRerank(query: string, documents: string[], topN?: number): Promise<NimRerankResult[]> {
  const key = config.embed.nimKey
  if (!key) throw new Error("NIM rerank: thiếu NIM_API_KEY")
  if (documents.length === 0) return []
  // timeout cứng 20s — cross-encoder trả trong vài giây; call treo không được kéo
  // kẹt pha research (đúng pattern các call GLM đều có giới hạn)
  const res = await fetch(`https://ai.api.nvidia.com/v1/retrieval/${config.nimRerankModel}/reranking`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, documents, top_n: topN ?? documents.length }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    // 404 "Function not found for account" = account chưa được cấp rerank —
    // message ngắn gọn để log fallback của researcher dễ đọc.
    throw new Error(`NIM rerank HTTP ${res.status}`)
  }
  const json = (await res.json().catch(() => null)) as {
    results?: { index?: number; logit?: number; relevance_score?: number; score?: number }[]
  } | null
  if (!json || !Array.isArray(json.results)) throw new Error("NIM rerank: response thiếu results[]")
  const out: NimRerankResult[] = []
  for (const r of json.results) {
    if (typeof r.index !== "number" || r.index < 0 || r.index >= documents.length) continue
    const raw = r.relevance_score ?? r.score
    let score: number
    if (typeof raw === "number" && Number.isFinite(raw)) {
      score = raw > 1 ? raw / 100 : raw // thang 0..1; thang 0..100 cũ thì chuẩn hoá
    } else if (typeof r.logit === "number" && Number.isFinite(r.logit)) {
      score = sigmoid(r.logit)
    } else {
      continue
    }
    out.push({ index: r.index, score: Math.max(0, Math.min(1, score)) })
  }
  return out
}
