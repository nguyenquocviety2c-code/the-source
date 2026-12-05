// Probe API rerank NIM thật: endpoint + response shape + hành vi cross-lingual.
// Cập nhật 06/12 sau khi TB chỉ ra NVIDIA đã đổi thế hệ model (probe 05/12 dùng
// tên cũ nv-rerankqa-mistral-4b-v3-ranker → 404 và TƯỞNG SAI rằng account chưa
// được cấp hàm — thực ra chỉ sai tên model). Thực tế verify 06/12:
//   model HIỆN TẠI nvidia/nemotron-3.5-rerank-8b (docs nvidia-nemotron-3_5-rerank-8b,
//   phát hành 2026-10-20) · schema RankRequest MỚI: {model, query: {text},
//   passages: [{text}], truncate} · response {rankings: [{index, logit}]}.
//   Các model cũ đã EOL: nv-rerankqa-mistral-4b-v3 (404-account),
//   llama-nemotron-rerank-1b-v2 (410 Gone 2026-08-25),
//   llama-nemotron-rerank-vl-1b-v2 (410 Gone 2026-11-16).
//   Biến thể nhẹ nvidia/nemotron-3.5-rerank-1b chạy cùng route (~0.4s/call,
//   không có trang docs chính thức).
// Chạy: env NIM_API_KEY=… node scripts/tmp/probe-nim-rerank.mjs (bun tự nạp .env)
const KEY = process.env.NIM_API_KEY
if (!KEY) { console.log("NO KEY — đọc .env trước khi chạy"); process.exit(1) }
const MODELS = [
  "nvidia/nemotron-3.5-rerank-8b", // hiện tại (docs chính thức)
  "nvidia/nemotron-3.5-rerank-1b", // biến thể nhẹ (~0.4s/call, không docs)
  "nvidia/nv-rerankqa-mistral-4b-v3", // cũ — đối chiếu EOL
  "nvidia/llama-nemotron-rerank-1b-v2", // cũ — đối chiếu EOL 2026-08-25
]
const DOCS = [
  "Reciprocal rank fusion (RRF) combines results from multiple retrieval methods by summing inverse ranks, outperforming individual retrieval systems on collections without relevance judgments.",
  "A hierarchical memory architecture for LLM agents compares MemGPT/Letta, Mem0 and Zep/Graphiti on long-horizon conversations with retrieval accuracy trade-offs.",
  "Passive sensor signals from smartphones predict depression relapse with stability and temporal dynamics metrics in ecological momentary assessment studies.",
  "Fine-tuning retrieval-augmented models with distractor documents improves robustness of performance against irrelevant retrieved passages.",
]
const QUERY_VI = "Phương pháp hợp nhất nhiều luồng retrieval (dense, sparse) bằng reciprocal rank fusion cho hệ thống RAG?"
const QUERY_EN = "How does reciprocal rank fusion combine multiple retrieval lists?"

async function call(model, q) {
  const res = await fetch(`https://ai.api.nvidia.com/v1/retrieval/${model}/reranking`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ model, query: { text: q }, passages: DOCS.map((d) => ({ text: d })), truncate: "END" }),
    signal: AbortSignal.timeout(45_000),
  })
  const text = await res.text()
  console.log(`\n== ${model} → HTTP ${res.status}`)
  try {
    const j = JSON.parse(text)
    if (Array.isArray(j.rankings)) {
      const lines = j.rankings.map((r) => `    idx=${r.index} logit=${r.logit ?? "-"}`)
      console.log("  keys:", Object.keys(j).join(","))
      console.log(lines.join("\n"))
      return j.rankings
    }
    console.log("  body:", text.slice(0, 300))
  } catch {
    console.log("  body:", text.slice(0, 300))
  }
  return null
}

async function main() {
  for (const model of MODELS) await call(model, QUERY_VI)
  // cross-lingual trên model hiện tại: VI vs EN query đối chiếu thứ tự
  for (const q of [QUERY_VI, QUERY_EN]) {
    const r = await call("nvidia/nemotron-3.5-rerank-8b", q)
    if (r) console.log(`  Q(${q.slice(0, 40)}…) rank → ${r.map((x) => x.index).join(" ")}`)
  }
}
main()
