// Verify RG-4: flag đọc đúng + adapter ném lỗi đúng thông điệp khi account chưa
// được cấp hàm rerank (thác Waterloo 404 gateway) — dispatcher researcher sẽ bắt
// lỗi này và thoái hoá về LLM listwise (xem rerankCandidates).
import { config } from "../../src/lib/config"
import { nimRerank } from "../../src/lib/nim-rerank"

async function main() {
  console.log("provider (env chưa đặt):", config.rerankProvider)
  console.log("model default:", config.nimRerankModel)
  try {
    const out = await nimRerank("RRF fusion RAG?", [
      "Reciprocal rank fusion combines retrieval lists by inverse ranks.",
      "Depression relapse prediction from passive sensors.",
    ])
    console.log("UNEXPECTED 200:", JSON.stringify(out))
  } catch (e) {
    console.log("adapter throws đúng:", String((e as Error).message))
  }
}
main()
