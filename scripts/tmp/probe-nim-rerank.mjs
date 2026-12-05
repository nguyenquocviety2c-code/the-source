// Probe API rerank NIM thật: endpoint + response shape + hành vi cross-lingual
const KEY = process.env.NIM_API_KEY
if (!KEY) { console.log("NO KEY — đọc .env trước khi chạy"); process.exit(1) }
const MODELS = ["nvidia/nv-rerankqa-mistral-4b-v3-ranker", "nvidia/llama-3.2-nv-rerankqa-1b-v2"]
const ENDPOINTS = ["https://integrate.api.nvidia.com/v1/reranking", "https://integrate.api.nvidia.com/v1/rerank"]
const DOCS = [
  "Reciprocal rank fusion (RRF) combines results from multiple retrieval methods by summing inverse ranks, outperforming individual retrieval systems on collections without relevance judgments.",
  "A hierarchical memory architecture for LLM agents compares MemGPT/Letta, Mem0 and Zep/Graphiti on long-horizon conversations with retrieval accuracy trade-offs.",
  "Passive sensor signals from smartphones predict depression relapse with stability and temporal dynamics metrics in ecological momentary assessment studies.",
  "Fine-tuning retrieval-augmented models with distractor documents improves robustness of performance against irrelevant retrieved passages.",
]
const QUERY_VI = "Phương pháp hợp nhất nhiều luồng retrieval (dense, sparse) bằng reciprocal rank fusion cho hệ thống RAG?"
const QUERY_EN = "How does reciprocal rank fusion combine multiple retrieval lists?"

async function main() {
  for (const url of ENDPOINTS) {
    for (const model of MODELS) {
      const body = { model, query: QUERY_VI, documents: DOCS, top_n: 4 }
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        const text = await res.text()
        console.log(`\n== ${url} · ${model} → HTTP ${res.status}`)
        try {
          const j = JSON.parse(text)
          const results = j.results ?? j.data ?? null
          console.log("  keys:", Object.keys(j).join(","))
          if (Array.isArray(results) && results.length > 0) {
            console.log("  item keys:", Object.keys(results[0]).join(","))
            const lines = results.map((r) => `    idx=${r.index} logit=${r.logit ?? r.relevance_logit ?? "-"} score=${r.score ?? r.relevance_score ?? "-"}`)
            console.log(lines.join("\n"))
          } else {
            console.log("  body:", text.slice(0, 300))
          }
        } catch {
          console.log("  body:", text.slice(0, 300))
        }
      } catch (e) {
        console.log(`\n== ${url} · ${model} → FETCH ERR ${String(e).slice(0, 120)}`)
      }
    }
  }
  // test cross-lingual: same endpoint best variant, EN query để đối chiếu scoring
  const url = ENDPOINTS[0]
  const model = MODELS[0]
  for (const q of [QUERY_VI, QUERY_EN]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, query: q, documents: DOCS, top_n: 4 }),
      })
      const j = await res.json().catch(() => null)
      if (!j || !j.results) { console.log("EN/VI test failed", res.status); continue }
      const order = j.results.map((r) => `${r.index}:${((r.logit ?? r.score ?? 0) + "").slice(0, 5)}`).join(" ")
      console.log(`\nQ(${q.slice(0, 40)}…) rank order → ${order}`)
    } catch (e) { console.log("q test err", String(e).slice(0, 100)) }
  }
}
main()
