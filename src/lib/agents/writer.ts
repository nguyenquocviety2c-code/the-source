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
        `Khung độ dài ${tierGuide}. ` +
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
      const seen = new Set<number>()
      const MARK_RE = /\[(\d{1,2})\]/g
      let m: RegExpExecArray | null
      while ((m = MARK_RE.exec(md)) !== null) {
        const n = Number(m[1])
        if (n < 1 || n > sources.length || seen.has(n)) continue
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
    const raw = await llm({ projectId: project.id, messages: [...messages, ...retryNote] })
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
  "5. Đây là 1 đoạn GIỮA bài — dịch LIÊN TỤC, TRỌN VẸN: không tóm tắt, không lược bớt câu nào, không thêm lời mở/ kết. Output CHỈ chứa bản dịch của đoạn, không bọc markdown code fence."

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
