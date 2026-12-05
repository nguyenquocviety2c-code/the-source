// NIM RERANKING (RG-4 · 05/12 — TB duyệt tích hợp NeMo Retriever rerank; SỬA MODEL
// 06/12 theo chỉ dẫn TB: NVIDIA đã đổi thế hệ) — cross-encoder xếp hạng nguồn ở TIER 3
// của retrieval v2.
//
// Thực tế đã verify live 06/12 bằng NIM_API_KEY của dự án (nhầm lẫn lúc đầu là
// do TÊN MODEL — TB chỉ ra NVIDIA đã đổi thế hệ, không phải account): cả họ
// rerank cũ NVIDIA đã RETIRE —
//   nvidia/nv-rerankqa-mistral-4b-v3       → route nhận biết nhưng "Function not
//                                            found for account" (đã EOL)
//   nvidia/llama-nemotron-rerank-1b-v2      → 410 Gone (EOL 2026-08-25)
//   nvidia/llama-nemotron-rerank-vl-1b-v2   → 410 Gone (EOL 2026-11-16)
// Model hosted HIỆN TẠI (docs nvidia-nemotron-3_5-rerank-8b · model card
// build.nvidia.com phát hành 2026-10-20 "Nemotron-3.5-Rerank-8B-BF16"):
//   POST https://ai.api.nvidia.com/v1/retrieval/{model}/reranking
//   body   {model, query: {text}, passages: [{text}, …], truncate: "END"}
//   resp   {rankings: [{index, logit}, …], usage} — theo docs: "passages sorted
//          by descending logit"; logit thang trôi → sigmoid về 0..1
// Không có top_n trong RankRequest (response trả đủ mọi passage); cặp query+passage
// phải lọt cửa sổ 10240 token — truncate:"END" để server tự cắt, không bị 4xx.
// Model đánh giá text retrieval trên 34 ngôn ngữ CÓ tiếng Việt → query VI xếp
// passage EN (cross-lingual — verify live 06/12 xếp đúng). Biến thể nhẹ
// nvidia/nemotron-3.5-rerank-1b chạy cùng route, ~0.4s/call nhưng KHÔNG có trang
// docs chính thức — chỉ là tuỳ chọn latency qua NIM_RERANK_MODEL.
// Caller (researcher.rerankCandidates) chịu trách nhiệm thoái hoá êm khi NIM lỗi:
// bắt lỗi → rơi về đường GLM listwise → RRF. KHÔNG ném chết pha.
import { config } from "./config"

export type NimRerankResult = { index: number; score: number } // score chuẩn hoá 0..1

// squash logit (thang trôi vô hạn) về 0..1
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))

/**
 * 1 câu truy vấn × N tài liệu → điểm liên quan từng tài liệu (0..1).
 * Parser DEFENSIVE theo schema RankResponse chính thức (rankings[{index, logit}]);
 * chấp nhận thêm tên cũ relevance_score/score nếu NVIDIA tiến hoá thang điểm —
 * có logit thì squash sigmoid; bỏ qua item lỗi shape (index ngoài phạm vi).
 */
export async function nimRerank(
  query: string,
  documents: string[],
  opts?: { model?: string },
): Promise<NimRerankResult[]> {
  const key = config.embed.nimKey
  if (!key) throw new Error("NIM rerank: thiếu NIM_API_KEY")
  if (documents.length === 0) return []
  const model = opts?.model || config.nimRerankModel
  // timeout cứng 45s — đã đo thực tế 8b: warm ~5s/call, cold start tới ~40s
  // (lần đầu sau idle); call treo không được kéo kẹt pha research
  const res = await fetch(`https://ai.api.nvidia.com/v1/retrieval/${model}/reranking`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      model,
      query: { text: query.slice(0, 1000) },
      passages: documents.map((d) => ({ text: d.slice(0, 2000) })),
      truncate: "END", // RankRequest: NONE mặc định sẽ TỪ CHỐI cặp quá 10240 token
    }),
    signal: AbortSignal.timeout(45_000),
  })
  if (!res.ok) {
    // message ngắn gọn để log fallback của researcher dễ đọc
    throw new Error(`NIM rerank HTTP ${res.status}`)
  }
  const json = (await res.json().catch(() => null)) as {
    rankings?: { index?: number; logit?: number }[]
    results?: { index?: number; logit?: number; relevance_score?: number; score?: number }[]
  } | null
  const list = json?.rankings ?? json?.results
  if (!json || !Array.isArray(list)) throw new Error("NIM rerank: response thiếu rankings[]")
  const out: NimRerankResult[] = []
  for (const r of list) {
    if (typeof r.index !== "number" || r.index < 0 || r.index >= documents.length) continue
    // discriminated union: rankings[] chỉ có logit; results[] cũ có thể có score
    const raw = (r as { relevance_score?: number; score?: number }).relevance_score ??
      (r as { score?: number }).score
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
