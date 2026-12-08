// THE SOURCE — cấu hình + swap-provider layer (Blueprint mục 8, 18.4)
// Mọi khoá chỉ đọc từ env (sandbox secrets) — không vào DB, không vào repo (BB 3.11)
// BB 24.7 — config giờ đọc env qua envVar (file-first, dùng fs) → SERVER-ONLY:
// client component cần DOMAIN_LABELS/STATUS_LABELS thì import từ @/lib/labels.
import { envVar } from "@/lib/env-file"

export const config = {
  // ── Embed swap-provider (BB 4.9, 17.1 A1): 1 model duy nhất cho toàn kho MVP
  embed: {
    get provider(): "local" | "nim" {
      return (process.env.EMBED_PROVIDER as "local" | "nim") || "local"
    },
    get model(): string {
      if (process.env.EMBED_MODEL) return process.env.EMBED_MODEL
      return this.provider === "nim" ? "nvidia/nemotron-3.5-embed-1b" : "local-hash-v1"
    },
    get dim(): number {
      const d = parseInt(process.env.EMBED_DIM || "", 10)
      return Number.isFinite(d) && d > 0 ? d : this.provider === "nim" ? 2048 : 512
    },
    get nimKey(): string | undefined {
      return process.env.NIM_API_KEY
    },
  },

  // ── Xuất bản: dry-run là MẶC ĐỊNH (acceptance 13.7); live khi TB bật PUBLISH_DRY_RUN=0 sau khi cấp token
  // BB 24.7 — đọc qua envVar (file-first): switch dry-run ghi vào .env/.env.local,
  // process.env của route bị mất theo chu kỳ reset worker dev
  get publishDryRun(): boolean {
    return (envVar("PUBLISH_DRY_RUN") || "1") !== "0"
  },

  // ── RB 9.6 (P0 11/2026) — feature flag retrieval v2: rollback không cần git.
  // "v1" = đường LightRAG cũ (vector top-k + fallback community);
  // "v2" = RRF fuse (dense + lexical) → rerank LLM gộp 1 call → trust filter.
  // Đọc file-first như publishDryRun để sống sót qua chu kỳ reset worker dev.
  get retrievalMode(): "v1" | "v2" {
    return envVar("RETRIEVAL_MODE") === "v2" ? "v2" : "v1"
  },

  // ── RG-1 (RAGS-01 · 24/11) — flag con đường đồ thị kgpath (trong v2):
  // "ppr" = Personalized PageRank (mặc định, docs/RAGS-UPGRADES.md mục 2);
  // "bfs" = duyệt hop cũ (rollback riêng không động RETRIEVAL_MODE).
  get retrievalKg(): "ppr" | "bfs" {
    return envVar("RETRIEVAL_KG") === "bfs" ? "bfs" : "ppr"
  },

  // ── RG-2 (RAGS-02 · 24/11) — flag HyDE có điều kiện trong CRAG-lite:
  // RETRIEVAL_HYDE=0 tắt (mặc định bật) — chỉ sinh tài liệu giả định khi
  // grader THIẾU + câu loại mô tả (RG-2b), trong cap researcher 8.
  get hydeOn(): boolean {
    return envVar("RETRIEVAL_HYDE") !== "0"
  },

  // ── RG-4 (05/12 — TB duyệt tích hợp NeMo Retriever rerank; SỬA MODEL 06/12) —
  // nhà cung cấp rerank ở TIER 3 của retrieval v2 (rerankCandidates trong researcher.ts):
  //   "llm" (mặc định) — GLM listwise gộp 1 call/project, tính llmUsed (đường hiện tại)
  //   "nim" — NeMo Retriever Reranking cross-encoder: KHÔNG tốn call GLM/llmBudget
  //           (giải phóng 1 trong 8 call researcher — RB 7). ĐÃ VERIFY LIVE 06/12
  //           với model đúng (TB chỉ ra NVIDIA đã đổi thế hệ — model cũ trong kế hoạch
  //           RG-4 sai tên): account được cấp sẵn hàm rerank, chỉ cần model HIỆN TẠI
  //           nvidia/nemotron-3.5-rerank-8b. Bật: đặt RERANK_PROVIDER=nim.
  //   "off" — tắt hẳn rerank (giữ thứ tự RRF — tiết kiệm cả call GLM lẫn call NIM).
  get rerankProvider(): "llm" | "nim" | "off" {
    const v = envVar("RERANK_PROVIDER")
    return v === "nim" || v === "off" ? v : "llm"
  },
  // Model rerank mặc định: nemotron-3.5-rerank-8b — model rerank hosted HIỆN TẠI
  // của NIM (model card 2026-10-20; NV đã retire các thế hệ cũ — probe 06/12:
  // nv-rerankqa-mistral-4b-v3 404-account, llama-nemotron-rerank-*-v2 410 Gone).
  // Đánh giá 34 ngôn ngữ CÓ tiếng Việt → query VI xếp passage EN (verify live).
  // Warm ~5s/call (cold start tới ~40s). Ghi đè bằng NIM_RERANK_MODEL khi cần —
  // vd nvidia/nemotron-3.5-rerank-1b (~0.4s/call, biến thể nhẹ không có docs).
  get nimRerankModel(): string {
    return envVar("NIM_RERANK_MODEL") || "nvidia/nemotron-3.5-rerank-8b"
  },

  // ── K1 (đánh giá kiến trúc · 04/12) — flag shadow mode RB 8.4: MẶC ĐỊNH TẮT.
  // 242 dòng shadow (15/11→03/12) đã chốt: v2 trả đúng tập cha của v1 ở 100%
  // cặp câu (đủ 6 nguồn dense của v1 + ~17 ứng viên cho rerank) — đối chiếu
  // thêm không cho thông tin mới, chỉ tốn gấp đôi retrieval mỗi lượt research.
  // Bật RETRIEVAL_SHADOW=1 khi nâng tier retrieval và cần A/B lại (ghi
  // RetrievalEval kind=shadow như cũ, retention 30 ngày).
  get shadowOn(): boolean {
    return envVar("RETRIEVAL_SHADOW") === "1"
  },

  // ── TB session
  // AUDIT 08/12 — đã BỎ 2 fallback hardcode cho TB_PASSWORD/SESSION_SECRET
  // (giá trị cũ từng nằm công khai trong repo nên không trích lại ở đây).
  // Thiếu env giờ lỗi rõ ràng thay vì chạy với secret mà cả internet đều đọc
  // được. env-guard (scripts/ts-env-restore.sh, chứa cả 2 key) bảo đảm sau
  // sandbox recycle .env/.env.local vẫn có đủ giá trị → không có kịch bản
  // rơi fallback.
  get tbPassword(): string {
    const v = process.env.TB_PASSWORD
    if (!v) throw new Error("TB_PASSWORD chưa cấu hình trong env (audit 08/12: đã bỏ fallback hardcode)")
    return v
  },
  get sessionSecret(): string {
    const v = process.env.SESSION_SECRET
    if (!v) throw new Error("SESSION_SECRET chưa cấu hình trong env (audit 08/12: đã bỏ fallback hardcode)")
    return v
  },

  // ── API keys (chỉ tình trạng — giá trị thật nằm env sandbox)
  // BB 24.7 — đọc file-first qua envVar(): TB nhập key ở module Cài đặt (PUT /api/settings)
  // ghi .env + .env.local, server đang chạy nhìn thấy ngay không cần restart.
  get openalexKey(): string | undefined {
    return envVar("OPENALEX_API_KEY")
  },
  get mediumToken(): string | undefined {
    return process.env.MEDIUM_TOKEN
  },
  get googleClientId(): string | undefined {
    return envVar("GOOGLE_CLIENT_ID")
  },
  get googleRefreshToken(): string | undefined {
    return envVar("GOOGLE_REFRESH_TOKEN")
  },
  get githubPat(): string | undefined {
    return process.env.GITHUB_PAT
  },
  get politeMailto(): string {
    return process.env.CONTACT_EMAIL || "the-source-research@proton.me"
  },
}
