// AGENT WRITER + TRANSLATOR (BB 5.1) — draft EN + bản dịch VN cho Blogger
// Đúng chuẩn nền tảng: Medium EN (nền sáng, mục con rõ) · Blogger VN (dịch, canonical trỏ Medium)
// Khung độ dài BB 26.1: quick 1.600–2.200 / deep 2.400–3.200 (standards.ts).
// 17/11/2026 (chỉ thị TB): BỎ mục '## AI disclosure' cuối bài + caption ảnh AI.
// BB 27: nhận spec riêng của TB (khung số từ, câu hỏi, góc khai thác, ghi chú) khi viết lại bài revision;
//        bài EN phải THUẦN TIẾNG ANH (TB 13/11: phát hiện tiếng Việt lẫn ở cuối bài Social Science).
import { db } from "../db"
import { llm, logAgentRun, parseJsonLoose } from "./llm"
import { checkLength, tierGuideText, hasVietnamese, type LengthCheck, type LengthOverride } from "../standards"
import { stripBannedParts, stripWrapperFence } from "../article-sanitize"
import { pubYear } from "../utils"
import type { Outline, RetrievedSource } from "./researcher"

export type DraftResult = {
  title: string
  subtitle: string
  contentMd: string
  wordCount: number
  lengthCheck: LengthCheck
  hasVietnamese: boolean // cơ khí: phát hiện ký tự tiếng Việt lẫn trong bản EN
  claims: { citationNo: number; claimText: string; roleInArg: string }[]
}

// BB 27 — spec riêng của TB cho bài này (trống = dùng chuẩn mặc định)
export type DraftOptions = {
  lengthOverride?: LengthOverride | null // khung số từ TB tự chỉnh (dialog Cài đặt)
  questions?: string[] // câu hỏi bài viết PHẢI trả lời
  angles?: string[] // ý/vấn đề cần khai thác xoay quanh chủ đề
  notes?: string | null // ghi chú/gợi ý của TB
}

export function countWords(md: string): number {
  return md
    .replace(/[#*`>\[\]()#-]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length
}

// ── BB 34.2 (25/11 — bài Rescorla-Wagner cụt giữa câu ở Cổng 2) ────────────────
// Writer viết CẢ BÀI 1 call (~24k ký tự ≈ ~6k token output) đụng trần output
// token mặc định của SDK → bài đứt MỘT CÂU giữa section 5/8, mất luôn phần kết +
// '## References' + '## Research Appendix' mà step machine vẫn ghi done (guard
// wordCount >= 150 không bắt được: bài "đủ dài" nhưng CHƯA XONG). Cùng bản chất
// lỗi BB 34.1 đã chữa cho Translator bằng dịch chunk; với Writer không chia nhỏ
// lúc viết (mất mạch toàn bài) mà: (a) trần output cao 16k token, (b) phát hiện
// cụt CƠ KHÍ, (c) TIẾP TỤC TỪ ĐÚNG CHỖ ĐỨT cho đến khi bài trọn vẹn.
// Chỉ thị TB 25/11: "ưu tiên hoàn thành đầy đủ của bài viết hơn giới hạn cao
// nhất — chấp nhận dài hơn max, KHÔNG chấp nhận ngắn hơn min; KHÔNG được cắt cụt
// phần cuối cho vừa khung". → prompt Writer + reviewer c7 đều mang chính sách này.

// Trần output cho mọi lượt viết/viết lại cả bài (đã đo: SDK chấp nhận, nhỏ hơn
// trần model; 16k token ≈ ~11k từ tiếng Anh — dư dả cho tier deep ~3,2k từ).
export const WRITER_MAX_TOKENS = 16384

// Bài dở giữa câu? Dòng cuối không kết bằng dấu chấm/hỏi/ch-than ngoặc — trừ
// heading/separator/dòng bảng (đoạn tốt vẫn có thể kết bằng ':' trong list).
export function endsMidSentence(md: string): boolean {
  const lines = md.trimEnd().split("\n")
  const last = (lines[lines.length - 1] || "").trim()
  if (!last) return true
  if (/^#{1,6}\s/.test(last) || /^[-*>`|]/.test(last)) return false
  return !/[.!?"')\]”]$/.test(last.replace(/\*+$/, ""))
}

// Bài viết xong phải có đủ 2 mục chốt '## References' + '## Research Appendix'
// (charter Writer) — thiếu 1 trong 2 hoặc dở giữa câu = bị cắt cụt.
export function articleLooksTruncated(md: string): boolean {
  return !/^##\s+References\b/m.test(md) || !/^##\s+Research\s+Appendix\b/m.test(md) || endsMidSentence(md)
}

// Ghép phần tiếp nối vào text cũ: khử trùng mối nối (GLM hay lặp lại đoạn cuối
// của text cũ ở đầu output) + quy tắc khoảng trắng theo kiểu tiếp nối.
export function joinContinuation(cur: string, cont: string): string {
  let c = cont.trim()
  const maxCheck = Math.min(600, cur.length, c.length)
  for (let k = maxCheck; k >= 40; k--) {
    if (cur.endsWith(c.slice(0, k))) {
      c = c.slice(k).trim()
      break
    }
  }
  if (!c) return cur
  if (c.startsWith("#")) return cur.replace(/\s+$/, "") + "\n\n" + c
  return cur.replace(/\s+$/, "") + " " + c
}

// Cứu vặt claim CƠ KHÍ từ marker [n] trong thân bài (khi khối ===CLAIMS=== bị
// cắt cụt cùng bài) — tách khỏi parseDraftResponse để TIẾP NỐI cũng dùng được.
export function salvageClaimsFromMarkers(
  md: string,
  validMax: number,
): { citationNo: number; claimText: string; roleInArg: string }[] {
  const out: { citationNo: number; claimText: string; roleInArg: string }[] = []
  const seen = new Set<number>()
  const MARK_RE = /\[(\d{1,2})\]/g
  let m: RegExpExecArray | null
  while ((m = MARK_RE.exec(md)) !== null) {
    const n = Number(m[1])
    if (n < 1 || n > validMax || seen.has(n)) continue
    seen.add(n)
    const sentStart = Math.max(0, md.lastIndexOf(".", m.index) + 1)
    const rel = md.slice(m.index).search(/[.!?](\s|$)/)
    const sentEnd = rel === -1 ? m.index + 220 : m.index + rel + 1
    const sentence = md.slice(sentStart, sentEnd).replace(/\s+/g, " ").trim()
    out.push({
      citationNo: n,
      claimText: (sentence || `Claim trích nguồn [${n}]`).slice(0, 500),
      roleInArg: "",
    })
  }
  return out
}

// Quy tắc RIÊNG chế độ tiếp nối (đi kèm system prompt gốc của lượt viết).
const CONTINUATION_RULES =
  "CONTINUATION MODE — the article above was cut off mid-stream by a technical output-token limit. Your ONLY job now: continue it exactly from where it stopped and bring it to a complete finish.\n" +
  "1. Output ONLY the continuation — NEVER repeat, restate or rewrite existing text; start mid-sentence exactly where the provided text stops.\n" +
  "2. Citation IDs: use ONLY the numbers in the provided source list — never invent new sources or IDs.\n" +
  "3. 100% ENGLISH. NO 'AI disclosure' section. NO open-questions section at the end.\n" +
  "4. COMPLETENESS BEATS LENGTH CAPS (editor-in-chief directive): the article may run past the nominal length frame — never truncate or compress the ending to fit; never end mid-sentence. Undershooting the minimum is NOT acceptable.\n" +
  "5. The article is finished ONLY when '## References' and '## Research Appendix' are both complete."

// Rò tiếng Việt THẬT gần như luôn chứa 1 trong ăâđêôơư (không có trong Anh/TBN) —
// hard-reject. VI_RE 1 ký tự (standards.ts) bắt cả tên riêng "Pellón" → chỉ cảnh báo.
const VI_HARD_RE = /[ăĂâÂđĐêÊôÔơƠưƯ]/

// Tiếp tục bài bị cắt: mỗi round 1 call (trần 16k), QA cứng (tiếng Việt lẫn /
// trích dẫn ngoài danh mục / mở bằng lời dẫn — thử lại kèm phản hồi lỗi, tối đa 2
// lượt/round), ghép mối nối, lặp tối đa 4 round cho đến khi bài trọn vẹn.
export async function completeTruncatedArticle(input: {
  projectId: string
  contentMd: string
  writerSystem: string // system prompt của lượt viết gốc (giữ vai + quy tắc)
  buildBrief: (md: string) => string // chỉ dẫn phần còn thiếu (dàn ý + danh nguồn)
  validCitationNos: number[] // số hiệu trích dẫn hợp lệ
}): Promise<{ contentMd: string; rounds: number }> {
  const valid = new Set(input.validCitationNos)
  let md = input.contentMd
  let rounds = 0
  for (let round = 1; round <= 4; round++) {
    if (!articleLooksTruncated(md)) break
    rounds++
    const tail = md.slice(-9000)
    const lastWords = md.trim().slice(-90)
    const endsCut = endsMidSentence(md)
    const userMsg =
      `=== ARTICLE WRITTEN SO FAR (final portion) ===\n${tail}\n\n` +
      `=== CURRENT STOP POINT — the text is cut ${endsCut ? "MID-SENTENCE" : "here"} at: "...${lastWords}" ===\n\n` +
      (endsCut
        ? `TASK: begin your reply with the exact words that COMPLETE this interrupted sentence ("...${lastWords} ______"), then continue seamlessly.\n`
        : "TASK: continue the article from the next paragraph.\n") +
      `${input.buildBrief(md)}\n\n` +
      `Continue now. Output the continuation ONLY — no preamble, no code fence, no repetition of existing text.`
    let cont = ""
    let why = ""
    for (let attempt = 1; attempt <= 2; attempt++) {
      const corrective =
        attempt > 1 && why ? `\n\n=== PREVIOUS ATTEMPT REJECTED: ${why}. Fix exactly that and try again. ===` : ""
      const raw = await llm({
        projectId: input.projectId,
        maxTokens: WRITER_MAX_TOKENS,
        messages: [
          { role: "assistant", content: `${input.writerSystem}\n\n${CONTINUATION_RULES}` },
          { role: "user", content: userMsg + corrective },
        ],
      })
      const cand = stripWrapperFence(raw).contentMd
      const badCites = [...cand.matchAll(/\[(\d{1,2})\]/g)]
        .map((m) => Number(m[1]))
        .filter((n) => !valid.has(n))
      why = ""
      if (VI_HARD_RE.test(cand)) why = "contains Vietnamese characters — must be 100% English"
      else if (badCites.length > 0) why = `cites invalid source numbers ${[...new Set(badCites)].join(",")} — only the listed numbers exist`
      else if (endsCut && /^[#>]/.test(cand)) why = "started with a heading instead of completing the interrupted sentence"
      else if (/^Here (is|'s)|^I'll|^I will|^Certainly|^Sure,|^Okay,/i.test(cand.slice(0, 12)))
        why = "opened with meta/preamble text instead of continuing the article"
      if (!why) {
        cont = cand
        break
      }
    }
    if (!cont) throw new Error(`Tiếp nối bài cụt bị QA chặn 2 lượt (${why}) — step fail để chạy lại`)
    md = joinContinuation(md, cont)
    await logAgentRun({
      agentRole: "writer",
      action: "complete_truncated",
      projectId: input.projectId,
      resultSummary: `Bài bị cắt cụt giữa chừng → tiếp nối round ${round}: +${cont.length} ký tự, tổng ${md.length} ký tự, hoàn chỉnh=${!articleLooksTruncated(md)}`,
    })
  }
  if (articleLooksTruncated(md)) {
    throw new Error(`Sau 4 round tiếp nối bài vẫn chưa trọn vẹn (thiếu References/Appendix hoặc dở giữa câu)`)
  }
  return { contentMd: md, rounds }
}

export async function draftArticle(project: {
  id: string
  code: string
  researchQuestions: unknown
  productType: string
  domain: string
}, outline: Outline, sources: RetrievedSource[], opts?: DraftOptions): Promise<DraftResult> {
  const sourceList = sources
    .map((s, i) => `[${i + 1}] ${s.title} — ${s.venue || "?"} (${pubYear(s.pubDate)})${s.doi ? ` — DOI: ${s.doi}` : ""}\n    ${(s.abstract || "").slice(0, 280)}`)
    .join("\n")

  const tierGuide = tierGuideText(project.productType, opts?.lengthOverride)

  // BB 27 — chỉ định riêng của TB (nếu có) — ghép vào user message cho Writer
  const tbSpec: string[] = []
  if (opts?.questions && opts.questions.length > 0) {
    tbSpec.push(`Câu hỏi bài viết PHẢI trả lời:\n${opts.questions.map((q) => `- ${q}`).join("\n")}`)
  }
  if (opts?.angles && opts.angles.length > 0) {
    tbSpec.push(`Ý/vấn đề cần khai thác xoay quanh chủ đề:\n${opts.angles.map((a) => `- ${a}`).join("\n")}`)
  }
  if (opts?.notes && opts.notes.trim()) {
    tbSpec.push(`Ghi chú của Tổng biên tập (ưu tiên cao nhất):\n${opts.notes.trim()}`)
  }
  const tbSpecBlock = tbSpec.length > 0 ? `\n\n=== CHỈ ĐỊNH CỦA TỔNG BIÊN TẬP (bắt buộc tuân theo) ===\n${tbSpec.join("\n\n")}` : ""

  // FIX 23/11/2026 (HEALTH-2026-11 + CSS lượt 5): GLM thỉnh thoảng sinh TIÊU ĐỀ xong
  // nhảy thẳng sang ===CLAIMS=== mà bỏ mất toàn bộ thân bài (bản 12–13 từ vẫn
  // "done" → tạo bài rác trong DB + đốt chuỗi phía sau). Tự THỬ LẠI ngay trong
  // cùng step tối đa 3 lượt (rẻ hơn để step fail chờ chạy lại cả chuỗi); hết
  // lượt → throw → step machine tự chạy lại lượt research sau.
  const messages: { role: "user" | "assistant"; content: string }[] = [
    {
      role: "assistant",
      content:
        "Bạn là WRITER của The Source (nghiên cứu ML × Xã hội). Viết bài EN cho Medium: nền tảng độc giả thông minh, văn mạch lạc, số liệu cụ thể, KHÔNG quảng cáo, KHÔNG slop. " +
        "NGÔN NGỮ TUYỆT ĐỐI: bài đăng nền tảng quốc tế phải 100% TIẾNG ANH — mọi tiêu đề, heading, disclaimer, phụ lục đều bằng tiếng Anh; tiếng Việt chỉ được xuất hiện trong bản dịch riêng, tuyệt đối không lẫn vào bài này. " +
        "QUY TẮC TRÍCH DẪN TUYỆT ĐỐI: mọi claim sự kiện/số liệu phải đánh số [n] trỏ nguồn được cung cấp. KHÔNG bịa nguồn, KHÔNG bịa số liệu. " +
        // TB 03/12 — nguồn gốc số liệu: nêu tên nghiên cứu + cách triển khai + người
        // thực hiện ngay trong bài (chỉ khi nguồn có đủ thông tin — không được bịa).
        "NGUỒN GỐC SỐ LIỆU (chỉ thị TB 03/12): khi nêu số liệu/kết quả lấy từ một nghiên cứu, thử nghiệm hay thí nghiệm nào đó, PHẢI nêu kèm TÊN nghiên cứu/thử nghiệm đó, CÁCH TRIỂN KHAI (thiết kế thí nghiệm, bối cảnh, quy mô) và NGƯỜI/TỔ CHỨC thực hiện — với điều kiện nguồn cung cấp các thông tin này; thông tin nào nguồn không có thì KHÔNG bịa ra, chỉ lược bỏ. " +
        `Khung độ dài ${tierGuide}. ` +
        // Chỉ thị TB 25/11 (BB 34.2 — vụ bài Rescorla-Wagner cụt giữa câu): hoàn
        // chỉnh bài > trần max — CHÍNH SÁCH: dưới min không chấp nhận; vượt max để
        // đủ nội dung được chấp nhận; không bao giờ cắt phần cuối cho vừa khung.
        "ĐỘ HOÀN CHỈNH ƯU TIÊN TRÊN MỌI KHUNG: nếu nội dung đầy đủ cần vượt khung max thì ĐƯỢC PHÉP VƯỢT — tuyệt đối KHÔNG cắt bớt phần cuối cho vừa khung, KHÔNG kết thúc giữa câu, KHÔNG ngắn hơn mức tối thiểu. Bài chỉ hoàn thành khi đủ phần kết + '## References' + '## Research Appendix'. " +
        "CẤU TRÚC PHÂN TÍCH CHIỀU SÂU (bắt buộc thể hiện rõ trong bài): mở bài nêu VẤN ĐỀ và tại sao quan trọng (hook thật, không giật tít); mỗi section phải đi sâu vào 1 ĐIỂM NHẤN — vấn đề được giải quyết là gì, cơ chế vì sao hoạt động/không hoạt động, bằng chứng số liệu [n]; so sánh nhiều góc nhìn, nêu điểm bất đồng trong văn liệu; kết bài nêu TRIỂN VỌNG mở ra + TÍNH ỨNG DỤNG thực tế + giới hạn còn tồn tại. " +
        "VĂN PHONG: giọng nhà nghiên cứu giải thích cho độc giả thông minh; câu văn sống, đa dạng cấu trúc; KHÔNG sáo rỗng, KHÔNG slop, KHÔNG liệt kê khô khan — phân tích là chính, liệt kê chỉ để minh họa. " +
        "Cuối bài bắt buộc: mục '## References' liệt kê [n] + DOI (KHÔNG viết mục AI disclosure — đã bỏ theo quyết định của Tổng biên tập 17/11/2026). " +
        "Kết thúc bằng phụ lục '## Research Appendix': 5–10 nguồn chú giải (mỗi nguồn 2–3 câu tiếng Anh) và danh mục dataset/metric. KHÔNG đưa câu hỏi mở/câu hỏi nghiên cứu tiếp theo vào bài — module Ý tưởng của hệ thống tự tổng hợp riêng. " +
        // FIX 23/11/2026: GLM từng bọc cả bài trong "```markdown … ```" (bài RAGS-01
        //   "Why LLM-Generated Document Embeddings…" hiện dạng Markdown thô ở Cổng 2)
        //   — cấm ngay trong prompt, và lớp lột fence ở dưới là bảo hiểm.
        "\n\nXuất kết cấu: bài viết Markdown đầy đủ (chỉ markdown thuần, không HTML), BẮT ĐẦU trực tiếp bằng dòng '# Tiêu đề' — KHÔNG bọc cả bài trong code fence (không có ```markdown hay ``` bao quanh), sau dòng ===CLAIMS=== xuất JSON: " +
        '{"claims":[{"citationNo":1,"claimText":"<claim trong bài>","roleInArg":"<vai trò trong lập luận>"}]} với MỖI trích dẫn ít nhất 1 claim.',
    },
    {
      role: "user",
      content:
        `Đề tài: ${project.code} (domain ${project.domain})\nCâu hỏi nghiên cứu: ${JSON.stringify(project.researchQuestions)}\n\nDàn ý (bắt buộc theo):\n${JSON.stringify(outline, null, 2)}\n\nNguồn đã kiểm:\n${sourceList}${tbSpecBlock}`,
    },
  ]

  // Tách 1 response thô → {contentMd, claims} (marker split + lột fence + khôi phục
  // claims từ marker trong bài khi GLM trả claims JSON hỏng — FIX 15/11 RAGS-00)
  const parseDraftResponse = (raw: string): { contentMd: string; claims: DraftResult["claims"] } => {
    // FIX rà soát 11/2026: cắt chuỗi quanh marker ===CLAIMS=== bằng regex khoan dung
    // (===CLAIMS===, === CLAIMS ===, ===== CLAIMS =====…) — trước đây indexOf cố định
    // + slice(splitIdx + 11) lệch 1 ký tự "=" và đổ toàn bộ response thành content
    // khi GLM viết marker có khoảng trắng → claims=[] → bài không trích dẫn nào.
    // FIX BB 29: parse claims qua parseJsonLoose (sửa \n thô trong chuỗi + code fence
    // + auto-close JSON cắt cụt) — JSON.parse strict hay fail khi GLM pretty-print.
    const markerMatch = raw.match(/={2,}\s*CLAIMS\s*={2,}/)
    // FIX 23/11/2026 (bài RAGS-01 hiện Markdown thô ở Cổng 2): GLM đôi khi bọc cả bài
    // trong fence "```markdown … ```" dù prompt đã cấm — lột wrapper ngay tại NGUỒN
    // trước khi mọi tầng phía sau tiêu thụ (đồng bộ với lớp lột fence Translator).
    const md = stripWrapperFence((markerMatch?.index != null ? raw.slice(0, markerMatch.index) : raw).trim()).contentMd
    let out: DraftResult["claims"] = []
    if (markerMatch?.index != null) {
      try {
        const jsonPart = raw.slice(markerMatch.index + markerMatch[0].length).trim()
        const parsed = parseJsonLoose<{ claims?: DraftResult["claims"] }>(jsonPart)
        out = parsed.claims ?? []
      } catch {
        out = []
      }
    }
    // Khôi phục CƠ KHÍ từ chính marker trong bài khi claims JSON hỏng/cắt cụt —
    // mỗi [n] hợp lệ sinh 1 link, claimText = câu chứa marker (xác định, miễn phí).
    if (out.length === 0) {
      out = salvageClaimsFromMarkers(md, sources.length)
    }
    return { contentMd: md, claims: out }
  }

  let contentMd = ""
  let claims: DraftResult["claims"] = []
  let wordCount = 0
  for (let attempt = 1; attempt <= 3; attempt++) {
    // Lượt thử lại kèm TIN NHẮN SỬA LỖI (gửi lại nguyên xi prompt cũ thì GLM hay
    // lặp đúng lỗi bỏ thân bài — nhắc cụ thể điểm sai đổi được hành vi model).
    const retryNote =
      attempt > 1
        ? [
            {
              role: "user" as const,
              content:
                `Lượt trước em chỉ trả tiêu đề và ===CLAIMS=== (${wordCount} từ) mà THIẾU HOÀN TOÀN phần thân bài. ` +
                `Viết LẠI từ đầu: dòng '# Tiêu đề', TIẾP THEO NGAY là bài viết Markdown ĐẦY ĐỦ tối thiểu 2400 từ (thân bài nhiều section '## …'), ` +
                `và CHỈ SAU KHI toàn bộ bài viết xong mới đến dòng ===CLAIMS=== cùng JSON claims cuối cùng. Tuyệt đối không bỏ phần thân bài.`,
            },
          ]
        : []
    const raw = await llm({ projectId: project.id, maxTokens: WRITER_MAX_TOKENS, messages: [...messages, ...retryNote] })
    const parsed = parseDraftResponse(raw)
    contentMd = parsed.contentMd
    claims = parsed.claims
    wordCount = countWords(contentMd)
    if (wordCount >= 150) break
    if (attempt < 3) {
      await logAgentRun({
        agentRole: "writer",
        action: "draft_en_retry",
        projectId: project.id,
        resultSummary: `GLM trả bài cụt (${wordCount} từ — thiếu thân bài) — thử lại lượt ${attempt + 1}/3 kèm tin nhắn sửa lỗi`,
      })
    }
  }
  if (wordCount < 150) {
    throw new Error(`GLM trả bài cụt cả 3 lượt (${wordCount} từ ở lượt cuối — thiếu thân bài) → step fail để lượt research sau sinh lại`)
  }

  // BB 34.2 (25/11 — bài Rescorla-Wagner): bài ĐỦ DÀI nhưng ĐỨT GIỮA CÂU, mất
  // References/Research Appendix vì 1 call viết cả bài đụng trần output token —
  // tiếp nối từ đúng chỗ đứt cho đến khi bài trọn vẹn (mỗi round 1 call 16k token).
  if (articleLooksTruncated(contentMd)) {
    const buildBrief = (md: string) => {
      const missing = outline.sections.filter((s) => !md.includes(s.heading))
      const sectionBlock =
        missing.length > 0
          ? `REMAINING OUTLINE SECTIONS (must appear, in this order, unless already present):\n${missing
              .map((s) => `## ${s.heading}\n${s.points.map((p) => `- ${p}`).join("\n")}`)
              .join("\n\n")}`
          : "All planned sections are present."
      return (
        `${sectionBlock}\n\n=== SOURCE LIST (cite ONLY these numbers) ===\n${sourceList}\n\n` +
        "After all sections: write '## References' listing every cited source [n] with full citation (authors, year, title, venue, DOI), then '## Research Appendix' (5–10 annotated sources of the list, 2–3 sentences each, plus a short catalog of datasets/metrics/paradigms). Finish the Appendix cleanly — that is the true end of the article."
      )
    }
    const done = await completeTruncatedArticle({
      projectId: project.id,
      contentMd,
      writerSystem: messages[0].content,
      buildBrief,
      validCitationNos: sources.map((_, i) => i + 1),
    })
    contentMd = done.contentMd
    // Claims: khối JSON gốc thường bị cắt cụt cùng bài → gộp số hiệu chưa có mặt
    // từ marker trong bài hoàn chỉnh (đủ ánh xạ ArticleSource cho fact-check).
    const have = new Set(claims.map((c) => c.citationNo))
    for (const s of salvageClaimsFromMarkers(contentMd, sources.length)) {
      if (!have.has(s.citationNo)) {
        claims.push(s)
        have.add(s.citationNo)
      }
    }
    wordCount = countWords(contentMd)
  }

  const titleMatch = contentMd.match(/^#\s+(.+)$/m)
  const subtitleMatch = contentMd.match(/^##\s+(.+)$/m)
  const lengthCheck = checkLength(wordCount, project.productType, opts?.lengthOverride)
  const viLeak = hasVietnamese(contentMd)

  await logAgentRun({
    agentRole: "writer",
    action: "draft_en",
    projectId: project.id,
    resultSummary: `Draft "${(titleMatch?.[1] || "").slice(0, 80)}" — ${wordCount} từ (khung ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")}: ${lengthCheck.verdict === "ok" ? "đúng khung" : lengthCheck.verdict === "short" ? "NGẮN" : "DÀI"})${viLeak ? " · CẢNH BÁO: phát hiện tiếng Việt lẫn trong bản EN" : ""}, ${sources.length} nguồn`,
  })

  return {
    title: (titleMatch?.[1] || `Research note ${project.code}`).replace(/^["“]|["”]$/g, ""),
    subtitle: subtitleMatch?.[1] || "",
    contentMd,
    wordCount,
    lengthCheck,
    hasVietnamese: viLeak,
    claims,
  }
}

// TRANSLATOR — bản dịch VN cho Blogger, canonical trỏ Medium (BB 3.9, 10)
// BB 34.1 — CHỐNG CỤT BÀI: dịch 1 LẦU CẢ BÀI (~25k ký tự) đụng trần output token của
// GLM → 6/6 bản VI live bị đứt giữa chừng giữa câu (phát hiện 15/11 trên bài Creative
// Paradox — TB báo "vấn đề dịch thuật"; kiểm tra ra toàn bộ đều cụt + sai thuật ngữ
// "AI sinh thách", "mạo chừ", "tác quyền"…). Giải pháp: chia bài theo ranh giới mục
// (## heading, mục dài cắt tiếp theo đoạn văn), mỗi chunk ≤ ~3.2k ký tự — mỗi lượt
// gọi GLM nhỏ, không bao giờ đụng trần. Tiêu đề dịch riêng (tittle quyết URL Blogger).

// Thuật ngữ GLM từng dịch sai — vừa vào prompt (chống sai ở nguồn) vừa vá hậu kiểm
// (fixViTranslation — lớp phòng thủ cuối cùng cho mọi bản dịch trong tương lai).
export const VI_TERM_RULES: [RegExp, string][] = [
  [/\bAI sinh thách\b/g, "AI sinh tạo"],
  [/\bsinh thách\b/g, "sinh tạo"],
  [/\bmạo chừ\b/gi, "nghịch lý"],
  [/sự mạo sáng tạo/g, "nghịch lý sáng tạo"],
  [/\btác quyền\b/g, "quyền tác giả"],
  [/khuôn khung lý thuyết/g, "khung lý thuyết"],
  [/khuôn khổ lý thuyết/g, "khung lý thuyết"],
  [/khuôn lý thuyết/g, "khung lý thuyết"],
  [/thiên tài độc thân/g, "thiên tài đơn độc"],
  [/tín dụng sáng tạo/g, "ghi công sáng tạo"],
  [/hai máy học kép/gi, "học máy kép"],
  [/bộ điều nhận thức/g, "bộ điều khiển nhận thức"],
  [/cơ chế biến mù/g, "cơ chế biến dị ngẫu nhiên"],
  [/chọn lọc giữ lại/g, "duy trì có chọn lọc"],
  // FIX 17/11/2026 (phát hiện khi A/B test bản dịch bài RAGS-00): glm-4-plus thỉnh
  // thoảng rò token Hán thẳng vào bản VI (范式 = paradigm/mô hình) + lỗi chính tả
  [/\u8303\u5f0f/g, "mô hình"], // 范式 — paradigm
  [/Đồ thức/g, "Đồ thị"],
  [/đồ thức/g, "đồ thị"],
  [/\bbất dù\b/g, "mặc dù"],
  // FIX 17/11 (vòng 2 — đo khi dịch bài Pipeline RAG 2841e139): GLM rò nửa dịch
  // "phức杂" (= phức tạp), "có thể引入 nhiễu" (= đưa nhiễu vào) — vá âm Hán Việt
  [/\u6742/g, "tạp"], // 杂 — tạp (phức tạp)
  [/\u5f15\u5165/g, "đưa vào"], // 引入 — đưa vào (chèn/nhận... theo ngữ cảnh)
  // FIX 17/11 (vòng 3b): các bản cache cũ dịch TRƯỚC khi có bước cách ly — token
  // Hán đã thay thành Latin nhưng dính chữ ("về范式" → "vềmô hình") — vá nốt dạng dính
  [/vềmô hình/g, "về mô hình"],
  [/mộtmô hình/g, "một mô hình"],
  // FIX 01/12 (bài GraphRAG 126 + Self-Route 132): GLM rò cụm Hán có space giữa ký
  // tự ("进 一 步 提 升", "根 本 上 略" — model nhả tiếng Trung thay VI; 3 lượt corrective
  // vẫn fail) → mỗi lần rò một từ KHÁC, vá từng фразe là đánh đu. Giải pháp: từ điển
  // CJK rò phổ biến (sắp theo độ dài giảm dần — cụm dài ăn trước), build regex cho
  // phép space giữa từng ký tự. Va TRƯỚC QA CJK → chunk được nhận thay vì đổ cả bài.
  ...[
    ["进一步提升", "tiếp tục nâng cao"],
    ["进一步增强", "tiếp tục tăng cường"],
    ["根本上", "về cơ bản"],
    ["基本上", "về cơ bản"],
    ["本质上", "về bản chất"],
    ["意味着", "có nghĩa là"],
    ["不仅", "không chỉ"],
    ["而且", "mà còn"],
    ["同时", "đồng thời"],
    ["此外", "ngoài ra"],
    ["例如", "ví dụ"],
    ["比如", "ví dụ"],
    ["包括", "bao gồm"],
    ["以及", "cùng với"],
    ["从而", "nhờ đó"],
    ["因此", "do đó"],
    ["所以", "vì vậy"],
    ["因为", "vì"],
    ["但是", "tuy nhiên"],
    ["然而", "tuy nhiên"],
    ["虽然", "mặc dù"],
    ["如果", "nếu"],
    ["通过", "thông qua"],
    ["使用", "sử dụng"],
    ["利用", "sử dụng"],
    ["提供", "cung cấp"],
    ["实现", "thực hiện"],
    ["重要", "quan trọng"],
    ["主要", "chủ yếu"],
    ["不同", "khác nhau"],
    ["相同", "giống nhau"],
    ["问题", "vấn đề"],
    ["方法", "phương pháp"],
    ["结果", "kết quả"],
    ["研究", "nghiên cứu"],
    ["系统", "hệ thống"],
    ["信息", "thông tin"],
    ["数据", "dữ liệu"],
    ["模型", "mô hình"],
    ["检索", "truy xuất"],
    ["知识", "tri thức"],
    ["用户", "người dùng"],
    ["任务", "nhiệm vụ"],
    ["性能", "hiệu năng"],
    ["效果", "hiệu quả"],
    ["质量", "chất lượng"],
    ["文本", "văn bản"],
    ["语言", "ngôn ngữ"],
    ["注意", "lưu ý"],
    ["显示", "cho thấy"],
    ["表明", "cho thấy"],
    ["表示", "biểu thị"],
    ["最后", "cuối cùng"],
    ["首先", "trước tiên"],
    ["可能", "có thể"],
    ["能够", "có thể"],
    ["可以", "có thể"],
    ["基于", "dựa trên"],
    ["基础", "nền tảng"],
    ["结合", "kết hợp"],
    ["减少", "giảm"],
    ["降低", "giảm"],
    ["增加", "tăng"],
    ["改善", "cải thiện"],
    ["改进", "cải thiện"],
    ["优化", "tối ưu hoá"],
    ["策略", "chiến lược"],
    ["忽略", "bỏ qua"],
    ["提升", "nâng cao"],
    ["提高", "nâng cao"],
    ["增强", "tăng cường"],
    ["加强", "củng cố"],
    ["更多", "nhiều hơn"],
    ["更好", "tốt hơn"],
    ["更", "hơn"],
    ["最", "nhất"],
    ["等等", "vân vân"],
  ].sort((a, b) => b[0].length - a[0].length).map(([cjk, vi]) => {
    const re = new RegExp(cjk.split("").join("\\s*"), "g")
    return [re, vi] as [RegExp, string]
  }),
  // ký tự đơn lẻ thường rò lẻ tẻ — vá âm tương đương an toàn ngữ pháp
  [/\u7684/g, "của"], // 的
  [/\u662f/g, "là"], // 是
  [/\u5728/g, "tại"], // 在
  [/\u548c/g, "và"], // 和
  [/\u4e0e/g, "và"], // 与
  [/\u6216/g, "hoặc"], // 或
  [/\u4e0a/g, "trên"], // 上
  [/\u4e2d/g, "trong"], // 中
  [/\u4e0b/g, "dưới"], // 下
  [/\u7565/g, "lược"], // 略 — rò hôm 01/12 (Self-Route: "根 本 上 略")
  [/\u6839/g, "căn"], // 根 — rò hôm 01/12
  [/\u672c/g, "bản"], // 本 — rò hôm 01/12
  // GLM từng dịch sai "embeddings" thành "lỗi nhúng" (bài Context-Augmented 17/11)
  [/lỗi nhúng/gi, "bộ nhúng"],
  // FIX 23/11 (TB báo ở RAGS-01): tiêu đề dịch "...TRONG CÁC NHIỆM VỤ TÌ KIẾM" —
  // đánh máy "tì kiếm"; 2 biến thể giữ đúng HOA/thường (rule thường không ép HOA)
  [/TÌ KIẾM/g, "TÌM KIẾM"],
  [/\btì kiếm\b/g, "tìm kiếm"],
]

// Vá hậu kiểm bản dịch VI theo bản đồ thuật ngữ (idempotent, chỉ chạy trên output VI)
export function fixViTranslation(md: string): { contentMd: string; fixed: number } {
  // FIX 17/11 (vòng 3): GLM dán token Hán SÁT chữ Việt không cách ("về范式") →
  // thay thẳng ra "vềmô hình" dính chữ. CÁCH LY bằng khoảng trắng trước khi vá:
  // chèn space giữa ký tự Hán và chữ cái Latin/Việt sát cạnh (2 chiều) —
  // dấu câu/khoảng trắng sẵn có không đụng.
  let out = md
    .replace(/([A-Za-z0-9À-Ỹà-ỹ])([\u3400-\u9fff\uf900-\ufaff])/g, "$1 $2")
    .replace(/([\u3400-\u9fff\uf900-\ufaff])([A-Za-z0-9À-Ỹà-ỹ])/g, "$1 $2")
  let fixed = 0
  for (const [re, to] of VI_TERM_RULES) {
    out = out.replace(re, () => {
      fixed++
      return to
    })
  }
  return { contentMd: out, fixed }
}

// Chia thân bài thành chunks theo ranh giới mục; mục dài quá thì cắt tiếp theo
// đoạn văn (\n\n). Chunk ĐẦU của mục mang heading, các chunk sau KHÔNG lặp lại
// heading (chống heading nhân đôi khi ghép). Bảng markdown nằm trọn trong 1
// "đoạn" nên không bao giờ bị cắt giữa hàng.
function splitBodyIntoChunks(md: string, maxChars = 3200): string[] {
  const chunks: string[] = []
  for (const section of md.split(/(?=^##\s)/m)) {
    if (!section.trim()) continue
    if (section.length <= maxChars) {
      chunks.push(section)
      continue
    }
    const headingMatch = section.match(/^##\s+[^\n]*\n?/)
    const heading = headingMatch ? headingMatch[0] : ""
    const rest = heading ? section.slice(heading.length) : section
    let cur = heading // chunk đầu của mục luôn mang heading
    let started = false // cur đã có nội dung (ngoài heading) chưa
    for (const para of rest.split(/\n\n+/)) {
      if (!para.trim()) continue
      if (!started) {
        cur = cur + (heading ? "\n\n" : "") + para
        started = true
      } else if (cur.length + para.length + 2 > maxChars) {
        chunks.push(cur)
        cur = para // chunk sau KHÔNG lặp heading — chống heading nhân đôi
      } else {
        cur += "\n\n" + para
      }
    }
    if (cur.trim()) chunks.push(cur)
  }
  return chunks
}

const VI_GLOSSARY =
  "THUẬT NGỮ CHUẨN (BẮT BUỘC): generative AI = AI sinh tạo · paradox = nghịch lý · agentic AI = AI tác nhân · " +
  "authorship = quyền tác giả · credit (ghi nhận đóng góp) = ghi công · framework = khung · lone genius = thiên tài đơn độc · " +
  "double machine learning = học máy kép · blind variation = biến dị ngẫu nhiên · selective retention = duy trì có chọn lọc · " +
  "audit = kiểm toán · sensitivity analysis = phân tích độ nhạy cảm. TUYỆT ĐỐI không bịa từ Hán Việt không tồn tại (như 'mạo chừ', 'sinh thách')."

const VI_IMG_CAPTION_RE = /^\*(Illustration:|Minh ho[ạa]|Minh hoa|Hình minh ho[ạa])/i

// BB 34.1 — TÁI ĐỊNH VỊ ẢNH deterministic cho bản VI: LLM dịch có thể làm rơi,
// làm trùng hoặc dời vị trí dòng ảnh. reembedImagesForVi cũ chỉ chèn ảnh THIẾU
// theo vị trí tỷ lệ (ảnh 1/1 → chèn CUỐI bài — sai vị trí cover) và không xử lý
// ảnh TRÙNG. Hàm này: (1) xoá mọi dòng ảnh + caption liền kề khỏi bản VI,
// (2) chèn lại đúng N ảnh (theo thứ tự bản EN) vào vị trí block tỷ lệ đúng —
// ảnh thứ 0 (cover) luôn chèn ngay đầu thân bài.
export function repositionViImages(enMd: string, viMd: string): { contentMd: string; images: number } {
  const enImgLines = enMd
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^!\[[^\]]*\]\(\/images\/articles\/[^)\s]+\)\s*$/.test(l))
  if (enImgLines.length === 0) return { contentMd: viMd, images: 0 }
  // (1) dọn sạch: bỏ mọi dòng ảnh + caption liền kề (bất kể vị trí/số lần xuất hiện)
  const lines = viMd.split("\n")
  const kept: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (/^!\[[^\]]*\]\(\/images\/articles\/[^)\s]+\)\s*$/.test(lines[i].trim())) {
      const next = lines[i + 1]
      if (next && VI_IMG_CAPTION_RE.test(next.trim())) i++
      continue
    }
    if (VI_IMG_CAPTION_RE.test(lines[i].trim())) continue // caption mồ côi (ảnh đã bị bỏ)
    kept.push(lines[i])
  }
  // (2) chèn lại đúng thứ tự EN: ảnh k/N → sau block round(k/N × (M−1)); k=0 → block 0
  const blocks = kept.join("\n").split(/\n{2,}/).filter((b) => b.trim().length > 0)
  // 17/11/2026: KHÔNG chèn caption "*Minh hoạ: AI tạo cho The Source*" nữa (chỉ thị TB)
  for (let k = 0; k < enImgLines.length; k++) {
    const at = k === 0 ? 0 : Math.min(blocks.length, Math.round((k / enImgLines.length) * (blocks.length - 1)))
    blocks.splice(at, 0, enImgLines[k])
  }
  return { contentMd: blocks.join("\n\n"), images: enImgLines.length }
}

const VI_CHUNK_PROMPT =
  "Bạn là TRANSLATOR của The Source (ấn phẩm nghiên cứu ML × Khoa học xã hội). Dịch ĐOẠN bài nghiên cứu EN → tiếng Việt tự nhiên, mạch lạc, đúng thuật ngữ chuyên ngành (kèm chữ gốc trong ngoặc lần đầu nếu cần). QUY TẮC BẮT BUỘC:\n" +
  "1. GIỮ NGUYÊN số hiệu trích dẫn [n], mọi link, mọi dòng markdown (# heading, bảng, danh sách, **bold**, *italic*).\n" +
  "2. GIỮ NGUYÊN CHÍNH XÁC từng dòng hình ảnh markdown ![alt](url) — không dịch alt, không xoá, không đổi URL, giữ đúng vị trí.\n" +
  "3. " + VI_GLOSSARY + "\n" +
  "4. Mục 'References' đổi tiêu đề thành 'Nguồn tham khảo' nhưng GIỮ NGUYÊN từng mục nguồn tiếng Anh (không dịch tên bài báo/tác giả); mục 'Research Appendix' → 'Phụ lục nghiên cứu' (dịch nội dung bên trong). Nếu đoạn có mục 'AI disclosure' thì XOÁ CẢ MỤC (heading + nội dung) khỏi bản dịch — Tổng biên tập đã bỏ mục này.\n" +
  "5. Đây là 1 đoạn GIỮA bài — dịch LIÊN TỤC, TRỌN VẸN: không tóm tắt, không lược bớt câu nào, không thêm lời mở/ kết. Output CHỈ chứa bản dịch của đoạn, không bọc markdown code fence.\n" +
  "6. TUYỆT ĐỐI KHÔNG để lọt ký tự Hán/Trung Quốc (kiểu 进一步, 提升, 增强) vào bản dịch — mọi chữ phải là TIẾNG VIỆT viết Latin. Khoản mục EN như 'further improve/enhance' dịch là 'tiếp tục nâng cao / tăng cường'."

// BB C2-nâng cấp 17/11/2026 (theo đề xuất của TB): PHIÊU DỊCH KHÔNG trừ ngân sách
// charter. Trần llmBudget là lớp CHỐNG VÒNG LẶP cho agent nghiên cứu (Scout/
// Researcher/Writer/Reviewer có thể tự quay vòng); Translator chạy đúng 1+N call/bài
// (N = số chunk ≤3.2k ký tự), có QA số heading/độ dài + idempotent key ở pha PUBLISH
// — không có rủi ro vòng lặp. Trừ budget khiến charter đã cạn (RAGS-00 40/40) không
// dịch nổi bài cho TB đọc song ngữ ở Cổng 2 (vụ "45/40 lệnh gọi" ngày 17/11).
// FIX 502 17/11/2026: KHÔNG dùng pool song song — đo trực tiếp: z.ai 429 chặn
// call đồng thời kéo dài (chỉ chịu nhịp tuần tự; llm() tự retry 429 backoff
// 20/40/60s). Thay vào đó API translate chuyển sang MÔ HÌNH JOB NỀN (response
// trả ngay, frontend poll) — tổng thời gian 60–90s không còn đụng gateway.
export async function translateArticle(input: {
  projectId: string
  title: string
  contentMd: string
  canonicalUrl: string | null
}): Promise<{ title: string; contentMd: string }> {
  // 0) SANITIZE bản EN trước khi dịch (chỉ thị TB 17/11): caption ảnh AI + mục
  //    AI disclosure bị bỏ khỏi input → không tốn lượt dịch cho phần sắp bị xoá,
  //    và bản VI ra đời đã sạch (lớp phòng thủ dưới chân còn quét lại 1 lần nữa).
  //    FIX 23/11: lột cả fence wrapper (nếu bài cũ bọc ```markdown) — không thì
  //    khối fence to đùng đi dịch tốn lượt + QA đếm heading bị lệch.
  const cleanEn = stripWrapperFence(input.contentMd).contentMd
  const cleanEnFull = stripBannedParts(cleanEn).contentMd
  // tách dòng tiêu đề # … khỏi thân bài (tiêu đề dịch riêng — quyết định URL Blogger)
  const bodyMd = cleanEnFull.replace(/^#\s+.+\n?/, "")
  // 1) TIÊU ĐỀ — gọi riêng, yêu cầu VIẾT HOA TOÀN BỘ theo quy ước tiêu đề VI của The Source
  const titleRaw = await llm({
    // KHÔNG truyền projectId — phiếu dịch không trừ ngân sách nghiên cứu (xả chú thích
    // đầu hàm); input.projectId vẫn dùng cho logAgentRun ghi vết theo charter.
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là TRANSLATOR của The Source. Dịch tiêu đề bài nghiên cứu sau sang tiếng Việt tự nhiên, CHÍNH XÁC THUẬT NGỮ, VIẾT HOA TOÀN BỘ (quy ước tiêu đề VI của ấn phẩm). " +
          VI_GLOSSARY +
          " Chỉ trả về DUY NHẤT tiêu đề đã dịch, không giải thích, không dấu ngoặc kép.",
      },
      { role: "user", content: input.title },
    ],
  })
  // FIX 17/11/2026: tiêu đề cũng chạy qua lớp vá thuật ngữ (trước đây chỉ thân bài)
  const title = fixViTranslation(titleRaw.trim().replace(/^["“']|["”']$/g, "")).contentMd
  // 2) THÂN BÀI — dịch từng chunk TUẦN TỰ (chống đụng trần output token — BB 34.1;
  //    chống 429 — xem chú thích đầu hàm)
  const chunks = splitBodyIntoChunks(bodyMd)
  const parts: string[] = []
  // QA NGAY TRONG CHUNK (17/11 — 2 vụ đo được trong ngày): mỗi chunk có BẤT BIẾN
  // số heading ## (mục luôn nguyên vẹn trong 1 chunk) và KHÔNG rò ký tự Hán.
  // Chunk hỏng (rò CJK kiểu 雑, hoặc làm rớt/nhân đôi heading) → dịch lại ĐÚNG
  // chunk đó (tối đa 3 lượt, kèm phản hồi lỗi lượt trước) — trước đây lỗi cục bộ
  // này đổ cả bài ở QA cuối, TB phải "Thử lại" toàn bài (vụ "EN có 10 heading
  // nhưng bản dịch chỉ 9").
  // Lưu ý vá thuật ngữ TRƯỚC khi kiểm CJK: các ký tự đã có rule (范式 → mô hình)
  // là "sạch được", không phải lý do dịch lại.
  const hasCjk = (s: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(s)
  const countH2 = (s: string) => (s.match(/^##\s/gm) || []).length
  for (const chunk of chunks) {
    const wantH2 = countH2(chunk)
    let t = ""
    let lastWhy = ""
    for (let attempt = 1; attempt <= 3; attempt++) {
      // Lượt 2+ kèm PHẢN HỒI LỖI LƯỢT TRƯỚC — mô hình tự sửa đúng chỗ hỏng
      // (đo thực tế 17/11: chunk cứ rò 杂 mãi nếu dịch lại mù — nêu lý do là sạch)
      const corrective =
        attempt > 1 && lastWhy
          ? `\n\n=== LƯỢT DỊCH TRƯỚC BỊ LỖI: ${lastWhy}. Dịch lại ĐÚNG: không lặp lỗi cũ, mọi chữ phải là TIẾNG VIỆT chuẩn — ký tự Hán (nếu có) phải viết dạng âm Hán Việt tương ứng (vd 杂 → tạp, 范 → phạm). ===`
          : ""
      const out = await llm({
        // KHÔNG truyền projectId — xem chú thích đầu hàm (phiếu dịch không trừ budget)
        messages: [
          { role: "assistant", content: VI_CHUNK_PROMPT },
          { role: "user", content: chunk + corrective },
        ],
      })
      let cand = out.trim()
      // GLM hay bọc code fence dù đã cấm — lột sạch; rồi VÁ THUẬT NGỮ
      cand = fixViTranslation(cand.replace(/^```(?:markdown|md|text)?\s*\n?/i, "").replace(/\n?```\s*$/, "")).contentMd
      if (hasCjk(cand)) {
        lastWhy = `rò ký tự Hán (${(cand.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).slice(0, 5).join(" ")})`
        continue // dịch lại chunk
      }
      if (countH2(cand) !== wantH2) {
        lastWhy = `sai số heading ## (cần ${wantH2}, có ${countH2(cand)})`
        continue // dịch lại chunk
      }
      t = cand
      break // chunk đạt chuẩn cả 2 QA — nhận
    }
    if (!t) {
      throw new Error(
        `Chunk hỏng sau 3 lượt dịch (${lastWhy}) — hãy bấm Thử lại; nếu lặp lại thì báo agent kiểm prompt.`,
      )
    }
    parts.push(t)
  }
  let body = parts.join("\n\n")
  // 3) vá thuật ngữ hậu kiểm (lớp phòng thủ cuối cùng) + SANITIZE lại bản VI
  //    (chỉ thị TB 17/11 — phòng GLM vẫn dịch/nuốt caption hoặc mục disclosure)
  body = stripBannedParts(fixViTranslation(body).contentMd).contentMd
  // 3.5) QA CHỐNG RÒ KÝ TỰ TRUNG QUỐC: glm-4-plus thỉnh thoảng nhả token Hán vào bản
  // VI (范式 đã có rule vá ở trên; ký tự lạ khác → ném lỗi để dịch lại chứ KHÔNG để
  // lọt lên blog — phát hiện 17/11 khi A/B test, 1 bài live từng rò 1 ký tự)
  const cjk = (title + "\n" + body).match(/[\u3400-\u9fff\uf900-\ufaff]/g)
  if (cjk) {
    throw new Error(
      `Bản dịch rò ký tự Trung Quốc (${[...new Set(cjk)].slice(0, 10).join(" ")}) — hãy dịch lại; nếu lặp lại thì bổ sung rule vá trong VI_TERM_RULES.`,
    )
  }
  // 4) BB 34.1 — tái định vị ảnh deterministic: dọn mọi dòng ảnh/trùng/caption
  //    mồ côi rồi chèn lại đúng N ảnh đúng vị trí (cover luôn đầu thân bài)
  const re = repositionViImages(cleanEn, body)
  body = re.contentMd
  // 5) QA cơ khí: đủ số mục heading như bản EN + bản dịch không ngắn bất thường —
  //    thiếu là ném lỗi chứ KHÔNG đăng bản cụt (bài học 6/6 bản VI cụt ngày 14/11)
  const enHeadings = (bodyMd.match(/^##\s/gm) || []).length
  const viHeadings = (body.match(/^##\s/gm) || []).length
  if (enHeadings > 0 && viHeadings !== enHeadings) {
    const enList = (bodyMd.match(/^##\s+.+$/gm) || []).map((h) => h.replace(/^##\s+/, "").slice(0, 40))
    const viList = (body.match(/^##\s+.+$/gm) || []).map((h) => h.replace(/^##\s+/, "").slice(0, 40))
    throw new Error(
      `Translator thiếu mục: EN có ${enHeadings} heading nhưng bản dịch chỉ ${viHeadings}. EN: ${enList.join(" | ")} — VI: ${viList.join(" | ")}`,
    )
  }
  if (body.length < bodyMd.length * 0.5) {
    throw new Error(`Bản dịch ngắn bất thường: VI ${body.length} ký tự < 50% EN ${bodyMd.length} — nghi bị cụt`)
  }
  // Blogger canonical: <link rel="canonical"> trỏ URL Medium trong phần đầu bài dịch (BB 23.2)
  const canonical = input.canonicalUrl ? `<!-- canonical: ${input.canonicalUrl} -->\n<link rel="canonical" href="${input.canonicalUrl}"/>\n` : ""
  await logAgentRun({
    agentRole: "translator",
    action: "translate_en_vi",
    projectId: input.projectId,
    resultSummary: `Dịch xong "${input.title.slice(0, 70)}" — ${chunks.length} chunk, VI ${body.length} ký tự vs EN ${bodyMd.length}, đủ ${viHeadings}/${enHeadings} mục`,
  })
  return { title, contentMd: canonical + "# " + title + "\n\n" + body }
}
