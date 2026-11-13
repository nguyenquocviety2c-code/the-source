// AGENT WRITER + TRANSLATOR (BB 5.1) — draft EN + bản dịch VN cho Blogger
// Đúng chuẩn nền tảng: Medium EN (nền sáng, mục con rõ) · Blogger VN (dịch, canonical trỏ Medium)
// Rubric #7: AI disclosure bắt buộc cuối bài. Khung độ dài BB 26.1: quick 1.600–2.200 / deep 2.400–3.200 (standards.ts).
// BB 27: nhận spec riêng của TB (khung số từ, câu hỏi, góc khai thác, ghi chú) khi viết lại bài revision;
//        bài EN phải THUẦN TIẾNG ANH (TB 13/11: phát hiện tiếng Việt lẫn ở cuối bài Social Science).
import { db } from "../db"
import { llm, logAgentRun, parseJsonLoose } from "./llm"
import { reembedImagesForVi } from "./illustrator"
import { checkLength, tierGuideText, hasVietnamese, type LengthCheck, type LengthOverride } from "../standards"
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

  const raw = await llm({
    projectId: project.id,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là WRITER của The Source (nghiên cứu ML × Xã hội). Viết bài EN cho Medium: nền tảng độc giả thông minh, văn mạch lạc, số liệu cụ thể, KHÔNG quảng cáo, KHÔNG slop. " +
          "NGÔN NGỮ TUYỆT ĐỐI: bài đăng nền tảng quốc tế phải 100% TIẾNG ANH — mọi tiêu đề, heading, disclaimer, phụ lục, câu hỏi mở đều bằng tiếng Anh; tiếng Việt chỉ được xuất hiện trong bản dịch riêng, tuyệt đối không lẫn vào bài này. " +
          "QUY TẮC TRÍCH DẪN TUYỆT ĐỐI: mọi claim sự kiện/số liệu phải đánh số [n] trỏ nguồn được cung cấp. KHÔNG bịa nguồn, KHÔNG bịa số liệu. " +
          `Khung độ dài ${tierGuide}. ` +
          "CẤU TRÚC PHÂN TÍCH CHIỀU SÂU (bắt buộc thể hiện rõ trong bài): mở bài nêu VẤN ĐỀ và tại sao quan trọng (hook thật, không giật tít); mỗi section phải đi sâu vào 1 ĐIỂM NHẤN — vấn đề được giải quyết là gì, cơ chế vì sao hoạt động/không hoạt động, bằng chứng số liệu [n]; so sánh nhiều góc nhìn, nêu điểm bất đồng trong văn liệu; kết bài nêu TRIỂN VỌNG mở ra + TÍNH ỨNG DỤNG thực tế + giới hạn còn tồn tại. " +
          "VĂN PHONG: giọng nhà nghiên cứu giải thích cho độc giả thông minh; câu văn sống, đa dạng cấu trúc; KHÔNG sáo rỗng, KHÔNG slop, KHÔNG liệt kê khô khan — phân tích là chính, liệt kê chỉ để minh họa. " +
          "Cuối bài bắt buộc: mục '## References' liệt kê [n] + DOI; sau đó mục '## AI disclosure' (tiếng Anh) ghi rõ bài được hỗ trợ nghiên cứu và biên tập bởi AI, con người Tổng biên tập duyệt. " +
          "Kết thúc bằng phụ lục '## Research Appendix': 5–10 nguồn chú giải (mỗi nguồn 2–3 câu tiếng Anh), danh mục dataset/metric, và 3–5 câu hỏi mở kiểm chứng được (tiếng Anh). " +
          "\n\nXuất kết cấu: bài viết Markdown đầy đủ (chỉ markdown thuần, không HTML), sau dòng ===CLAIMS=== xuất JSON: " +
          '{"claims":[{"citationNo":1,"claimText":"<claim trong bài>","roleInArg":"<vai trò trong lập luận>"}]} với MỖI trích dẫn ít nhất 1 claim.',
      },
      {
        role: "user",
        content:
          `Đề tài: ${project.code} (domain ${project.domain})\nCâu hỏi nghiên cứu: ${JSON.stringify(project.researchQuestions)}\n\nDàn ý (bắt buộc theo):\n${JSON.stringify(outline, null, 2)}\n\nNguồn đã kiểm:\n${sourceList}${tbSpecBlock}`,
      },
    ],
  })

  // FIX rà soát 11/2026: cắt chuỗi quanh marker ===CLAIMS=== bằng regex khoan dung
  // (===CLAIMS===, === CLAIMS ===, ===== CLAIMS =====…) — trước đây indexOf cố định
  // + slice(splitIdx + 11) lệch 1 ký tự "=" và đổ toàn bộ response thành content
  // khi GLM viết marker có khoảng trắng → claims=[] → bài không trích dẫn nào.
  // FIX BB 29: parse claims qua parseJsonLoose (sửa \n thô trong chuỗi + code fence
  // + auto-close JSON cắt cụt) — JSON.parse strict hay fail khi GLM pretty-print.
  const markerMatch = raw.match(/={2,}\s*CLAIMS\s*={2,}/)
  const contentMd = (markerMatch?.index != null ? raw.slice(0, markerMatch.index) : raw).trim()
  let claims: DraftResult["claims"] = []
  if (markerMatch?.index != null) {
    try {
      const jsonPart = raw.slice(markerMatch.index + markerMatch[0].length).trim()
      const parsed = parseJsonLoose<{ claims?: DraftResult["claims"] }>(jsonPart)
      claims = parsed.claims ?? []
    } catch {
      claims = []
    }
  }

  const titleMatch = contentMd.match(/^#\s+(.+)$/m)
  const subtitleMatch = contentMd.match(/^##\s+(.+)$/m)
  const wordCount = countWords(contentMd)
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
export async function translateArticle(input: {
  projectId: string
  title: string
  contentMd: string
  canonicalUrl: string | null
}): Promise<{ title: string; contentMd: string }> {
  const raw = await llm({
    projectId: input.projectId,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là TRANSLATOR của The Source. Dịch bài nghiên cứu EN → tiếng Việt tự nhiên, giữ thuật ngữ chuyên ngành kèm chữ gốc trong ngoặc khi cần, GIỮ NGUYÊN số hiệu trích dẫn [n], giữ link DOI. Giữ markdown. " +
          // UI-ILL · BB 28: ảnh minh hoạ đã nhúng trong bản EN — dịch không được làm rơi
          "GIỮ NGUYÊN CHÍNH XÁC từng dòng hình ảnh markdown ![alt](url) — không dịch alt, không xoá, không đổi URL, giữ đúng vị trí trong bài. " +
          "Bắt đầu output bằng dòng: [title] TIÊU ĐỀ VIỆT /title] rồi đến thân bài.",
      },
      {
        role: "user",
        content: `Tiêu đề gốc: ${input.title}\n\n${input.contentMd}`,
      },
    ],
  })
  let title = input.title
  let body = raw
  const m = raw.match(/\[title\]([\s\S]*?)\/title\]/)
  if (m) {
    title = m[1].trim()
    body = raw.slice(m.index! + m[0].length).trim()
  }
  // UI-ILL · BB 28 — safety-net: LLM vẫn làm rơi dòng ảnh nào đó thì chèn lại
  // chính xác theo vị trí tỷ lệ (không tin tưởng tuyệt đối output LLM)
  const re = reembedImagesForVi(input.contentMd, body)
  body = re.contentMd
  // Blogger canonical: <link rel="canonical"> trỏ URL Medium trong phần đầu bài dịch (BB 23.2)
  const canonical = input.canonicalUrl ? `<!-- canonical: ${input.canonicalUrl} -->\n<link rel="canonical" href="${input.canonicalUrl}"/>\n` : ""
  return { title, contentMd: canonical + body }
}
