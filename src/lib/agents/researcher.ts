// AGENT RESEARCHER (BB 5.1) — retrieval nguồn thật 2 tầng LightRAG (BB 21.5):
//  vector top-k (RPC/cosine) → mở rộng 1 hop đồ thị → dàn ý trích dẫn (outline)
// Dữ liệu đọc từ GraphRAG ngay trong DB — KHÔNG bịa nguồn.
// BB 26.1: nguồn lõi quick ≤10 / deep ≤14 (đủ cho khung quick 1.600–2.200 / deep 2.400–3.200 từ).
//
// P0 (RB 4, 11/2026) — đường v2 bật qua RETRIEVAL_MODE=v2 (RB 9.6):
//  dense + lexical → RRF fuse (đúng chuẩn k=60, fuse ở tầm SOURCE) → rerank LLM gộp
//  1 call/project → filter trust → fallback community khi < 3 nguồn.
import { db } from "../db"
import { vectorTopK, expandHops, globalTopCommunities, communityPaperNodes } from "../graph"
import { logAgentRun, llmJson } from "./llm"
import { tierOf } from "../standards"
import { pubYear } from "../utils"
import { config } from "../config"
import { nimRerank } from "../nim-rerank"
import { cosine, parseEmbed } from "../embed"
import {
  retrieveForQuestions,
  shadowV1ForQuestions,
  logShadow,
  embedQueryCached,
  type PerQuestionResult,
} from "../retrieval"

export type RetrievedSource = {
  sourceId: string
  nodeId: string
  title: string
  doi: string | null
  venue: string | null
  // Date khi đọc trực tiếp từ DB; ISO string khi đi qua output JSON của step
  // machine (resume lượt trước) — luôn đọc qua helper pubYear() cho an toàn.
  pubDate: Date | string | null
  abstract: string | null
  trust: number
  score: number
}

export async function collectSources(
  project: {
    id: string
    code: string
    researchQuestions: unknown
    productType?: string
    domain?: string // P0 v2 — lọc lexical theo lĩnh vực (RB 4.1)
  },
  opts?: { jobId?: string },
): Promise<RetrievedSource[]> {
  // RB 9.6 — feature flag: v1 = đường cũ nguyên vẹn; v2 = RRF + rerank (P0)
  // + router mềm/kgpath/CRAG-lite (P1)
  if (config.retrievalMode === "v2") return collectSourcesV2(project, opts)
  return collectSourcesV1(project)
}

async function collectSourcesV1(
  project: {
    id: string
    code: string
    researchQuestions: unknown
    productType?: string
  },
): Promise<RetrievedSource[]> {
  const questions = (project.researchQuestions as { q: string }[]) || []
  const seen = new Map<string, RetrievedSource>()

  for (const rq of questions) {
    // tầng cục bộ LightRAG: vector top-k → mở rộng 1 hop (k=6, hop=1 — BB 22.1)
    const top = await vectorTopK(rq.q, 6, { kind: "paper" })
    const hopIds = await expandHops(top.map((t) => t.id), 1)
    const nodes = await db.graphNode.findMany({
      where: { id: { in: [...hopIds] }, kind: "paper" },
      take: 40,
    })
    const nodeById = new Map(nodes.map((n) => [n.id, n]))
    const topScores = new Map(top.map((t) => [t.id, t.score]))
    for (const t of top) {
      const n = nodeById.get(t.id)
      if (!n) continue
      const sid = (n.props as Record<string, unknown> | null)?.sourceId as string | undefined
      if (!sid) continue // stub node không có nguồn thật
      const src = await db.source.findUnique({ where: { id: sid } })
      if (!src || src.retracted) continue
      if ((src.trustScore ?? 0) < 0.5) continue // min trust 0.5 (BB 22.1)
      const key = src.id
      if (!seen.has(key)) {
        seen.set(key, {
          sourceId: src.id,
          nodeId: n.id,
          title: src.title,
          doi: src.doi,
          venue: src.venue,
          pubDate: src.pubDate,
          abstract: src.abstract,
          trust: src.trustScore ?? 0.5,
          score: topScores.get(t.id) ?? 0.05,
        })
      }
    }
  }
  // GraphRAG global mode (Phase 2): câu hỏi rộng / kho cục bộ còn non → tìm CỘNG ĐỒNG Leiden
  // phù hợp nhất rồi lấy paper lõi của cộng đồng đó — không bị giới hạn ở top-k cục bộ
  if (seen.size < 3) {
    for (const rq of questions) {
      const comms = await globalTopCommunities(rq.q, 2)
      for (const c of comms) {
        if (c.score <= 0.02 || seen.size >= 6) break
        const papers = await communityPaperNodes(c.key, 5)
        for (const p of papers) {
          if (seen.has(p.sourceId)) continue
          const src = await db.source.findUnique({ where: { id: p.sourceId } })
          if (!src || src.retracted) continue
          if ((src.trustScore ?? 0) < 0.5) continue
          seen.set(p.sourceId, {
            sourceId: src.id,
            nodeId: p.nodeId,
            title: src.title,
            doi: src.doi,
            venue: src.venue,
            pubDate: src.pubDate,
            abstract: src.abstract,
            trust: src.trustScore ?? 0.5,
            score: c.score * 0.8, // điểm cộng đồng — hạ nhẹ so với khớp trực tiếp
          })
        }
      }
    }
  }
  const list = [...seen.values()].sort((a, b) => b.trust + b.score - (a.trust + a.score))
  const cap = tierOf(project.productType ?? "quick") === "quick" ? 10 : 14 // BB 26.1: quick ≤10 / deep+series ≤14 nguồn lõi
  return list.slice(0, cap)
}

// ── P0→P1 (RB 4 + RB 5) — REtrieval v2: router mềm + RRF + rerank + CRAG-lite ──

type V2Candidate = RetrievedSource & { rrf: number; rerank?: number }

// RG-4 (05/12 — TB duyệt NeMo Retriever rerank; model SỬA 06/12) — dispatcher
// nhà cung cấp:
//   RERANK_PROVIDER=off  → bỏ rerank (giữ thứ tự RRF, tiết kiệm call)
//   RERANK_PROVIDER=nim  → cross-encoder NIM (KHÔNG tốn call GLM/llmBudget —
//                          giải phóng 1 trong 8 call researcher RB 7). ĐÃ
//                          VERIFY LIVE 06/12: account được cấp sẵn hàm rerank
//                          với model đúng nvidia/nemotron-3.5-rerank-8b (model
//                          cũ trong kế hoạch RG-4 sai tên — TB chỉ ra NVIDIA đổi
//                          thế hệ). Lỗi NIM/gateway → thoái hoá êm về đường LLM
//                          listwise bên dưới, đúng pattern graceful degradation
//                          của retrieval v2
//   mặc định "llm"       → GLM listwise gộp 1 call/project (đường hiện tại)
async function rerankCandidates(
  questions: { q: string }[],
  cands: V2Candidate[],
  projectId: string,
): Promise<"nim" | "llm" | "none"> {
  if (cands.length <= 3) return "none" // quá ít ứng viên — không tốn call
  if (config.rerankProvider === "off") return "none"
  if (config.rerankProvider === "nim") {
    try {
      await nimRerankCandidates(questions, cands)
      return "nim"
    } catch (e) {
      // lỗi gateway NIM (mất key / model đổi tên / 5xx) — rơi về listwise GLM:
      // pipeline không chết, ranking vẫn có tầng TIER 3
      console.warn("[rerank] NIM lỗi — thoái hoá về LLM listwise:", String((e as Error).message).slice(0, 120))
    }
  }
  await llmRerankCandidates(questions, cands, projectId)
  return "llm"
}

// RG-4 — rerank bằng NeMo Retriever Reranking NIM (cross-encoder nemotron-3.5-
// rerank-8b, multilingual có tiếng Việt — query VI xếp passage EN ổn): mỗi câu hỏi
// 1 call riêng (RankRequest nhận 1 query × N passage), điểm ứng viên = MAX qua các
// câu hỏi (nguồn mạnh cho BẤT KỲ câu hỏi nào đều giá trị — cùng ngữ nghĩa chấm
// "đúng chủ đề câu hỏi" của listwise cũ). Pool top ~20 sau RRF như đường LLM (RB 4.2).
// Các call chạy SONG SONG (Promise.allSettled) — 8b warm ~5s/call nhưng cold start
// tới ~40s; song song để 3 câu hỏi không cộng dồn thành phút. 1 câu lỗi shape →
// bỏ kết quả câu đó (điểm còn lại vẫn dùng); TẤT CẢ lỗi → ném để dispatcher thoái
// hoá về LLM listwise.
async function nimRerankCandidates(questions: { q: string }[], cands: V2Candidate[]): Promise<void> {
  const pool = cands.slice(0, 20)
  const passages = pool.map((c) => `${c.title}. ${(c.abstract || "").slice(0, 200)}`)
  const settled = await Promise.allSettled(questions.map((q) => nimRerank(q.q, passages)))
  let ok = 0
  for (const s of settled) {
    if (s.status !== "fulfilled") continue
    ok++
    for (const r of s.value) {
      const c = pool[r.index]
      if (!c) continue
      c.rerank = Math.max(c.rerank ?? 0, r.score)
    }
  }
  if (ok === 0 && settled.length > 0) {
    throw new Error(`NIM rerank: 0/${settled.length} câu hỏi thành công (${String((settled.find((s) => s.status === "rejected") as PromiseRejectedResult | undefined)?.reason?.message ?? "?").slice(0, 80)})`)
  }
}

// RB 4.2A — rerank LLM listwise GỘP: 1 call cho cả project, xếp hạng toàn bộ
// câu hỏi × ứng viên. Xáo trộn trước khi gán id c1..cN để khử thiên lệch vị trí
// (RB 9.1). Lỗi LLM / vượt budget → giữ nguyên thứ tự RRF (thoái hoá êm, không chết pha).
async function llmRerankCandidates(
  questions: { q: string }[],
  cands: V2Candidate[],
  projectId: string,
): Promise<void> {
  // RB 7 — chừa ≥ 2 call cho outline/draft: cạn budget thì bỏ rerank
  const proj = await db.project.findUnique({
    where: { id: projectId },
    select: { llmUsed: true, llmBudget: true },
  })
  const remaining = (proj?.llmBudget ?? 0) - (proj?.llmUsed ?? 0)
  if (proj && remaining <= 2) return

  const pool = cands.slice(0, 20) // RB 4.2: rerank top ~20 sau RRF
  const shuffled = [...pool]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  const cidOf = new Map<string, string>() // sourceId → cid
  const lines = shuffled.map((c, i) => {
    const cid = `c${i + 1}`
    cidOf.set(c.sourceId, cid)
    return `${cid} | ${c.title} (${c.venue || "?"}, ${pubYear(c.pubDate)}) | ${(c.abstract || "").slice(0, 200)}`
  })
  try {
    const out = await llmJson<{ ranked?: { id: string; score: number }[] }>({
      projectId,
      jsonMode: true,
      messages: [
        {
          role: "assistant",
          content:
            "Bạn là bộ XẾP HẠNG NGUỒN của The Source. Nhiệm vụ: chấm điểm mức liên quan (0..1) của từng ứng viên " +
            "nguồn nghiên cứu so với TẬP câu hỏi nghiên cứu. Chấm theo: đúng chủ đề câu hỏi > cùng lĩnh vực gần đúng > " +
            "chỉ chung chung > không liên quan. Thứ tự ứng viên đã bị XÁO TRỘN — tuyệt đối không suy diễn từ vị trí. " +
            'Trả JSON: {"ranked": [{"id": "c1", "score": 0.9}, ...]} — đủ MỌI ứng viên, id đúng như đưa vào.',
        },
        {
          role: "user",
          content:
            `Câu hỏi nghiên cứu: ${JSON.stringify(questions.map((q) => q.q))}\n\n` +
            `Ứng viên nguồn (thứ tự xáo trộn):\n${lines.join("\n")}`,
        },
      ],
    })
    const byCid = new Map(
      (out.ranked ?? []).map((r) => [r.id, Math.max(0, Math.min(1, Number(r.score) || 0))]),
    )
    for (const c of pool) {
      const s = byCid.get(cidOf.get(c.sourceId)!)
      if (s !== undefined) c.rerank = s
    }
  } catch {
    // BudgetExceededError / lỗi LLM → giữ thứ tự RRF (graceful degradation)
  }
}

// ── RB 5.1 — CRAG-LITE: grader gộp + query rewrite (TIER 3) ─────────────
// Grader 1 call chấm TOÀN BỘ câu hỏi cùng lúc; THIẾU → viết lại query cho đúng
// khía cạnh thiếu (1 call gộp) → chạy lại tầng thuần retrieveForQuestions (0 LLM).
// Vòng lặp tối đa 2, cap researcher 8 call/project gồm rerank (RB 7).

const RESEARCHER_CALL_CAP = 8 // RB 7: rerank(1) + grader/rewrite (≤7)
const BUDGET_RESERVE = 9 // chừa cho outline(1) + writer(1–6) + review đầu

async function budgetRemaining(projectId: string): Promise<number> {
  const p = await db.project.findUnique({
    where: { id: projectId },
    select: { llmUsed: true, llmBudget: true },
  })
  return p ? p.llmBudget - p.llmUsed : 0
}

type GraderOut = { verdict: "ĐỦ" | "THIẾU"; missing: { q: string; what: string }[] }

async function gradeSources(questions: { q: string }[], cands: V2Candidate[], projectId: string): Promise<GraderOut> {
  const lines = cands
    .slice(0, 14)
    .map((c, i) => `${i + 1}. ${c.title} (${c.venue || "?"}, ${pubYear(c.pubDate)}) — ${(c.abstract || "").slice(0, 150)}`)
    .join("\n")
  const out = await llmJson<GraderOut>({
    projectId,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là GRADER nguồn của The Source. Xét xem bộ nguồn ứng viên đã xếp hạng có ĐỦ chất liệu trả lời " +
            "TRỌN VẸN mọi câu hỏi nghiên cứu không (mỗi câu cần: bằng chứng trực tiếp đúng chủ đề + đủ khía cạnh). " +
            'Trả JSON: {"verdict": "ĐỦ"|"THIẾU", "missing": [{"q": "<câu hỏi còn thiếu>", "what": "<thiếu khía cạnh gì, cụ thể>"}]}. ' +
            "ĐỦ thì missing để mảng rỗng.",
      },
      {
        role: "user",
        content: `Câu hỏi nghiên cứu:\n${questions.map((q, i) => `Q${i + 1}. ${q.q}`).join("\n")}\n\nBộ nguồn ứng viên:\n${lines}`,
      },
    ],
  })
  return {
    verdict: out.verdict === "THIẾU" ? "THIẾU" : "ĐỦ",
    missing: Array.isArray(out.missing) ? out.missing.slice(0, 5) : [],
  }
}

async function rewriteQueries(missing: { q: string; what: string }[], projectId: string): Promise<{ q: string; type?: string }[]> {
  const out = await llmJson<{ queries?: { q: string; type?: string }[] }>({
    projectId,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Viết lại các câu hỏi nghiên cứu dưới đây thành câu hỏi TÌM KIẾM MỚI bằng tiếng Anh, bổ sung đúng khía " +
            "cạnh đang thiếu (mục what), giữ thuật ngữ chuyên ngành, thêm từ khoá đồng nghĩa dễ khớp title/abstract. " +
            'Trả JSON: {"queries": [{"q": "...", "type": "mô tả|nhân quả|dự báo"}]} — 1 câu mới cho MỖI câu thiếu.',
      },
      {
        role: "user",
        content: JSON.stringify(missing),
      },
    ],
  })
  return (out.queries ?? []).filter((r) => r.q && r.q.length > 8).slice(0, 5)
}

// ── RG-2 (RAGS-02 · 24/11) — HyDE: sinh TÀI LIỆU GIẢ ĐỊNH ──────────────
// ~120 từ EN, cấu trúc như abstract thật (bối cảnh → phương pháp → kết quả →
// hệ quả) — độ dài ≈ abstract trong kho → embedding input_type="passage" đối
// xứng phân phối với corpus (đúng cơ chế RAGS-02 vượt embedding câu hỏi trực
// tiếp). 1 CALL cho TẤT CẢ câu (gộp — tiết kiệm cap), chỉ gọi khi grader THIẾU
// và còn quỹ call; lỗi → bỏ danh sách hyde lượt đó (không chặn CRAG).
async function hydeAbstracts(queries: string[], projectId: string): Promise<string[]> {
  const out = await llmJson<{ docs?: string[] }>({
    projectId,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Với mỗi câu hỏi nghiên cứu dưới đây, viết 1 ABSTRACT GIẢ ĐỊNH của bài báo lý tưởng trả lời đúng câu đó — " +
            "tiếng Anh, khoảng 120 từ, cấu trúc như abstract thật: bối cảnh (1–2 câu) → phương pháp/khía cạnh chính → " +
            "kết quả định lượng cụ thể → hệ quả. Dùng thuật ngữ chuyên ngành chuẩn của lĩnh vực để văn phong và từ vựng " +
            "khớp abstract trong kho tài liệu. Đây là tài liệu GIẢ ĐỊNH cho truy vấn — không cần đúng số liệu thật. " +
            'Trả JSON: {"docs": ["abstract 1", "abstract 2", ...]} — đúng số lượng và thứ tự câu hỏi.',
      },
      {
        role: "user",
        content: queries.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      },
    ],
  })
  return (out.docs ?? []).filter((d) => typeof d === "string" && d.length > 200).slice(0, 5)
}

async function collectSourcesV2(
  project: {
    id: string
    code: string
    researchQuestions: unknown
    productType?: string
    domain?: string
    keywords?: unknown
  },
  opts?: { jobId?: string },
): Promise<RetrievedSource[]> {
  const questions = (project.researchQuestions as { q: string; type?: string }[]) || []
  const domain = project.domain ?? null

  // FIX 23/11 (HEALTH-2026-11): câu hỏi nghiên cứu bằng tiếng Việt không chia sẻ
  // từ khoá nào với văn liệu Anh ("tín hiệu cảm biến thụ động" vs "passive sensing")
  // → dense/FTS bắt sai nguồn medical-ML chung chung. Charter có sẵn keywords tiếng
  // Anh — ghép thành 1 CÂU TRUY VẤN BỔ SUNG cho tầng retrieval (đúng tinh thần
  // query-expansion; grader/rerank/outline vẫn dùng câu hỏi THẬT).
  const kwAll = (Array.isArray(project.keywords) ? project.keywords : []) as string[]
  const kwEn = kwAll.filter((k) => /^[\x20-\x7E]+$/.test(k.trim()) && k.trim().length > 2).slice(0, 6)
  const retrievalQuestions =
    kwEn.length >= 2 ? [...questions, { q: kwEn.join(" "), type: "mô tả" as const }] : questions

  // ── TIER 0–1 (thuần, không LLM): router mềm theo type + RRF fuse mọi danh sách
  const { perQuestion, aggregate, nodeIdBySource } = await retrieveForQuestions(retrievalQuestions, { domain })

  // ── RB 8.4 — SHADOW MODE (chỉ TIER 0–1): TUỲ CHỌN qua RETRIEVAL_SHADOW=1.
  // K1 (04/12/2026 — chốt sau đánh giá kiến trúc): 242 dòng shadow (15/11→03/12)
  // đã đủ chốt — v2 trả ĐÚNG TẬP CHA của v1 ở 100% cặp câu hỏi (chứa đủ 6 nguồn
  // dense của v1 + thêm ~17 ứng viên cho rerank TIER 3) · shadow-analysis:
  // docs/golden/shadow-analysis-2026-12-04.md. Đối chiếu ngày nữa không cho thông
  // tin mới, chỉ tốn gấp đôi khối lượng retrieval mỗi lượt research → MẶC ĐỊNH TẮT.
  // Bật lại khi nâng tier retrieval cần A/B: ghi RETRIEVAL_SHADOW=1 vào .env —
  // chạy song song v1 + ghi cả hai vào RetrievalEval (retention 30 ngày) như cũ,
  // không tốn thêm call LLM (embed rẻ, không tính budget).
  if (config.shadowOn && opts?.jobId && perQuestion.length > 0) {
    try {
      const v1Rows = await shadowV1ForQuestions(questions)
      await logShadow(opts.jobId, perQuestion, v1Rows)
    } catch {
      // shadow không bao giờ chặn pipeline chính (RB 8.4)
    }
  }

  // nạp nguồn thật của aggregate (đã qua lọc trust trong retrieveForQuestions)
  const rows = aggregate.size
    ? await db.source.findMany({ where: { id: { in: [...aggregate.keys()] }, retracted: false, trustScore: { gte: 0.5 } } })
    : []
  const cands: V2Candidate[] = rows.map((r) => ({
    sourceId: r.id,
    nodeId: nodeIdBySource.get(r.id) ?? "",
    title: r.title,
    doi: r.doi,
    venue: r.venue,
    pubDate: r.pubDate,
    abstract: r.abstract,
    trust: r.trustScore ?? 0.5,
    score: 0, // điền sau khi xếp hạng cuối
    rrf: aggregate.get(r.id) ?? 0,
  }))

  // ── TIER 3 (RB 5.1) — CRAG-lite loop: grader → rewrite → retrieve lại (thuần),
  // tối đa 2 vòng. Mọi vòng ghi vào AgentRun (lessons) để phân tích sau.
  // RG-2 (24/11): vòng THIẾU thêm HyDE — sinh tài liệu giả định cho câu MÔ TẢ
  // (RG-2b: nhân quả đã có đồ thị mạnh — không nhân call; dự báo điểm gãy
  // temporal — digest+FTS đã lo) → re-retrieve kèm hydeText → danh sách hyde
  // RRF thứ 6 trong retrieveForQuestions. Số call/vòng: grader 1 + rewrite 1
  // + hyde 1 = 3 → tối đa 2 vòng ≤ 6, + rerank 1 = 7 ≤ 8 (RB 7 giữ nguyên).
  let spent = 0
  const graderLog: string[] = []
  let hydeUsed = false
  const hydeLog: string[] = []
  for (let round = 1; round <= 2; round++) {
    if (cands.length < 3) break // kho non — để fallback community lo phần còn thiếu
    if (spent + 1 > RESEARCHER_CALL_CAP - 1) break // chừa 1 call cho rerank cuối
    if ((await budgetRemaining(project.id)) <= BUDGET_RESERVE) break
    let g: GraderOut
    try {
      g = await gradeSources(questions, cands, project.id)
      spent++
    } catch {
      break // lỗi LLM/budget → dứt điểm với bộ nguồn hiện có
    }
    graderLog.push(`v${round}:${g.verdict}${g.missing.length ? `(${g.missing.length} thiếu)` : ""}`)
    if (g.verdict !== "THIẾU" || g.missing.length === 0) break
    if (round === 2) break // hết vòng — dứt điểm dù vẫn thiếu (RB 5.1 #2)
    if (spent + 1 > RESEARCHER_CALL_CAP - 1 || (await budgetRemaining(project.id)) <= BUDGET_RESERVE) break
    let rewrites: { q: string; type?: string }[]
    try {
      rewrites = await rewriteQueries(g.missing, project.id)
      spent++
    } catch {
      break
    }
    if (rewrites.length === 0) break
    // ── RG-2 — HyDE có điều kiện (RG-2b): chỉ câu MÔ TẢ, gộp 1 call, trong cap
    const descRw = rewrites.filter((r) => r.type === "mô tả")
    let hydeByQ = new Map<string, string>()
    if (config.hydeOn && descRw.length > 0 && spent + 1 <= RESEARCHER_CALL_CAP - 1 && (await budgetRemaining(project.id)) > BUDGET_RESERVE) {
      try {
        const docs = await hydeAbstracts(descRw.map((r) => r.q), project.id)
        spent++
        descRw.forEach((r, i) => {
          if (docs[i]) hydeByQ.set(r.q, docs[i])
        })
        hydeUsed = hydeByQ.size > 0
        hydeLog.push(`v${round}:${hydeByQ.size}/${descRw.length} tài liệu`) // v{round}:{n}/{m}
      } catch {
        hydeLog.push(`v${round}:lỗi-bỏ-qua`) // HyDE lỗi → không chặn CRAG — chỉ mất danh sách hyde
      }
    }
    // chạy lại tầng thuần với câu hỏi viết lại (0 LLM) → gộp điểm tốt nhất
    // (RG-2: câu có tài liệu giả định mang kèm hydeText — danh sách thứ 6)
    const more = await retrieveForQuestions(
      rewrites.map((r) => ({ q: r.q, type: r.type, hydeText: hydeByQ.get(r.q) })),
      { domain },
    )
    for (const [sid, r] of more.aggregate) {
      if (r > (aggregate.get(sid) ?? 0)) aggregate.set(sid, r)
      const nid = more.nodeIdBySource.get(sid)
      if (nid && !nodeIdBySource.has(sid)) nodeIdBySource.set(sid, nid)
    }
    const known = new Set(cands.map((c) => c.sourceId))
    const newIds = [...more.aggregate.keys()].filter((id) => !known.has(id))
    if (newIds.length > 0) {
      const addRows = await db.source.findMany({
        where: { id: { in: newIds }, retracted: false, trustScore: { gte: 0.5 } },
      })
      for (const r of addRows) {
        cands.push({
          sourceId: r.id,
          nodeId: nodeIdBySource.get(r.id) ?? "",
          title: r.title,
          doi: r.doi,
          venue: r.venue,
          pubDate: r.pubDate,
          abstract: r.abstract,
          trust: r.trustScore ?? 0.5,
          score: 0,
          rrf: aggregate.get(r.id) ?? 0,
        })
      }
    }
  }

  // ── RELEVANCE GATE (23/11 — bài học CSS-2026-11-3): RRF/kgpath/global trộn nguồn
  // lệch hẳn chủ đề vào pool (bài "Algorithmic fairness" lọt vào đề tài Rescorla-
  // Wagner) → Writer cite phải → R1/R3 chặn "trích dẫn không liên quan". Lọc CƠ KHÍ
  // trước rerank: cosine giữa vector câu hỏi (max qua các câu) và vector node của
  // nguồn — chỉ bỏ ứng viên lệch HOÀN TOÀN (< 0.35 với mọi câu hỏi). Nguồn không
  // đo được (thiếu node/embed) được giữ nguyên. Chỉ áp khi pool còn đủ dày (≥ 8 sau
  // lọc hoặc lọc giữ nguyên nếu làm pool xuống dưới 6) — không phá project nguồn mỏng.
  {
    const gated = [...cands]
    const withNodeId = gated.filter((c) => c.nodeId)
    if (withNodeId.length > 0) {
      const nodes = await db.graphNode.findMany({
        where: { id: { in: withNodeId.map((c) => c.nodeId) }, kind: "paper" },
        select: { id: true, embed: true },
      })
      const embedByNode = new Map(nodes.map((n) => [n.id, parseEmbed(n.embed)]))
      const qvs = await Promise.all(questions.map((q) => embedQueryCached(q.q)))
      const kept: typeof gated = []
      for (const c of gated) {
        const nv = c.nodeId ? embedByNode.get(c.nodeId) : null
        if (!nv) {
          kept.push(c) // không đo được — không chặn
          continue
        }
        const best = Math.max(...qvs.map((qv) => cosine(qv, nv)))
        if (best >= 0.35) kept.push(c)
      }
      if (kept.length >= 6 || kept.length === gated.length) {
        const dropped = gated.length - kept.length
        if (dropped > 0) {
          cands.length = 0
          cands.push(...kept)
          try {
            await logAgentRun({
              agentRole: "researcher",
              action: "relevance_gate",
              projectId: project.id,
              resultSummary: `Relevance gate: bỏ ${dropped} ứng viên lệch chủ đề (cosine < 0.35 với mọi câu hỏi) — còn ${kept.length}`,
            })
          } catch {
            /* log không chặn */
          }
        }
      }
    }
  }

  // ── RB 4.2A — rerank gộp 1 call/project trên pool cuối cùng (SAU CRAG để nguồn
  // viết lại cũng được xếp hạng, tránh rerank 2 lần)
  const rerankPath = await rerankCandidates(questions, cands, project.id)

  // ── fallback community khi kho cục bộ non — giữ nguyên ngữ nghĩa v1 (BB 22.1)
  if (cands.length < 3) {
    for (const rq of questions) {
      const comms = await globalTopCommunities(rq.q, 2)
      for (const c of comms) {
        if (c.score <= 0.02 || cands.length >= 6) break
        const papers = await communityPaperNodes(c.key, 5)
        for (const p of papers) {
          if (cands.some((x) => x.sourceId === p.sourceId)) continue
          const src = await db.source.findUnique({ where: { id: p.sourceId } })
          if (!src || src.retracted) continue
          if ((src.trustScore ?? 0) < 0.5) continue
          cands.push({
            sourceId: src.id,
            nodeId: p.nodeId,
            title: src.title,
            doi: src.doi,
            venue: src.venue,
            pubDate: src.pubDate,
            abstract: src.abstract,
            trust: src.trustScore ?? 0.5,
            score: 0,
            rrf: c.score * 0.8, // điểm cộng đồng — hạ nhẹ so với khớp trực tiếp
          })
        }
      }
    }
  }

  // xếp hạng cuối: điểm rerank (nếu có) > RRF; nguồn cộng đồng (không rerank) ở sau
  cands.sort((a, b) => (b.rerank ?? -1) - (a.rerank ?? -1) || b.rrf - a.rrf)
  const cap = tierOf(project.productType ?? "quick") === "quick" ? 10 : 14 // BB 26.1: quick ≤10 / deep+series ≤14
  const finalList = cands.slice(0, cap).map((c) => ({ ...c, score: Math.round(((c.rerank ?? c.rrf) + Number.EPSILON) * 1000) / 1000 }))

  // ghi vết CRAG + router vào AgentRun (RB 5.1 yêu cầu phi chức năng — phân tích sau)
  // RG-4 — call researcher chỉ đếm call GLM: đường nim không tốn call (+0), đường
  // llm (kể cả fallback từ nim) tốn 1 — đếm đúng cả khi thoái hoá giữa chừng
  const rerankCall = rerankPath === "llm" ? 1 : 0
  try {
    await logAgentRun({
      agentRole: "researcher",
      action: "collect_v2_diag",
      projectId: project.id,
      resultSummary: `P1: ${cands.length} ứng viên · ${perQuestion.filter((p) => p.firstModeHit).length}/${perQuestion.length} hit mode đầu · CRAG [${graderLog.join(" → ") || "bỏ qua"}] · ${spent + rerankCall} call researcher${rerankPath === "nim" ? " (rerank=NIM, 0 call GLM)" : ""}`,
      lessons: {
        router: perQuestion.map((p: PerQuestionResult) => ({ q: p.question.slice(0, 120), type: p.qType, firstMode: p.firstMode, hit: p.firstModeHit, cascaded: p.cascaded })),
        crag: { rounds: graderLog, spent },
        // RG-1 (24/11) — đường đồ thị đang dùng (ppr|bfs) để đọc chẩn đoán từ vết
        kg: config.retrievalKg,
        // RG-4 (05/12) — đường rerank đã CHẠY THẬT (nim | llm | none): nim kẹt
        // endpoint sẽ hiện llm (fallback) — soi hậu quả thoái hoá từ AgentRun
        rerank: rerankPath,
        // RG-2 (24/11) — HyDE: {used, rounds} như hồ sơ mục 3.3
        hyde: { used: hydeUsed, rounds: hydeLog },
        candidates: cands.length,
      },
    })
  } catch {
    // log chẩn đoán không bao giờ làm chết pipeline
  }

  return finalList
}

export type Outline = {
  thesis: string
  sections: { heading: string; points: string[]; sourceRefs: number[] }[]
}

export async function makeOutline(project: {
  id: string
  code?: string
  researchQuestions: unknown
  productType: string
}, sources: RetrievedSource[], opts?: { questions?: string[] }): Promise<Outline> {
  const sourceList = sources.map((s, i) => `[${i + 1}] ${s.title} (${s.venue || "?"}, ${pubYear(s.pubDate)})${s.doi ? ` doi:${s.doi}` : ""}\n    abstract: ${(s.abstract || "").slice(0, 320)}`).join("\n")
  const tier = tierOf(project.productType)
  const sectionsGuide =
    tier === "quick"
      ? "4–6 sections, mỗi section 250–400 từ"
      : "6–8 sections, mỗi section 300–450 từ"
  // BB 27 — câu hỏi do TB chỉ định (dialog Cài đặt) thì dùng đúng chúng, không dùng charter
  const questions = opts?.questions && opts.questions.length > 0 ? opts.questions : (project.researchQuestions as { q: string }[]) || []
  const out = await llmJson<Outline>({
    projectId: project.id,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là RESEARCHER của The Source. Nhiệm vụ: dựng dàn ý bài viết nghiên cứu POPULAR SCIENCE CHUẨN — mỗi luận điểm gắn nguồn số [n] thật ở trên, không thêm nguồn ngoài. " +
          "DÀN Ý PHẢI CÓ CHIỀU SÂU: (1) thesis trả lời TRỰC TIẾP câu hỏi nghiên cứu, nêu được vấn đề + vì sao quan trọng; " +
          "(2) sections đi theo logic: vấn đề/context → bằng chứng & điểm nhấn chính (phân tích cơ chế vì sao, không liệt kê suông) → điểm bất đồng/tranh luận trong văn liệu → triển vọng + tính ứng dụng + giới hạn; " +
          "(3) mỗi section có 3–5 points, mỗi point là một luận điểm CẦN PHÂN TÍCH (không phải mẩu tin). " +
          `Trả JSON: {"thesis": "luận điểm 1 câu", "sections": [{"heading": "...", "points": ["..."], "sourceRefs": [1,2]}]}. ${sectionsGuide}. HEADING TIẾNG ANH (bài đăng phải thuần EN).`,
      },
      {
        role: "user",
        content:
          `Câu hỏi nghiên cứu: ${JSON.stringify(questions)}\nLoại sản phẩm: ${project.productType}\n\nNguồn đã kiểm (trust ≥ 0.5, không rút hồi):\n${sourceList}`,
      },
    ],
  })
  return out
}

export async function logResearch(projectId: string, summary: string): Promise<string> {
  return logAgentRun({
    agentRole: "researcher",
    action: "collect_and_outline",
    projectId,
    resultSummary: summary,
  })
}
