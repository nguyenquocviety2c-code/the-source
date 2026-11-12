// AGENT WRITER + TRANSLATOR (BB 5.1) — draft EN + bản dịch VN cho Blogger
// Đúng chuẩn nền tảng: Medium EN (nền sáng, mục con rõ) · Blogger VN (dịch, canonical trỏ Medium)
// Rubric #7: AI disclosure bắt buộc cuối bài. Khung độ dài BB 26.1: quick 1.600–2.200 / deep 2.400–3.200 (standards.ts).
import { db } from "../db"
import { llm, logAgentRun } from "./llm"
import { checkLength, tierGuideText, type LengthCheck } from "../standards"
import type { Outline, RetrievedSource } from "./researcher"

export type DraftResult = {
  title: string
  subtitle: string
  contentMd: string
  wordCount: number
  lengthCheck: LengthCheck
  claims: { citationNo: number; claimText: string; roleInArg: string }[]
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
}, outline: Outline, sources: RetrievedSource[]): Promise<DraftResult> {
  const sourceList = sources
    .map((s, i) => `[${i + 1}] ${s.title} — ${s.venue || "?"} (${s.pubDate?.getUTCFullYear() || "?"})${s.doi ? ` — DOI: ${s.doi}` : ""}\n    ${(s.abstract || "").slice(0, 280)}`)
    .join("\n")

  const tierGuide = tierGuideText(project.productType)

  const raw = await llm({
    projectId: project.id,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là WRITER của The Source (nghiên cứu ML × Xã hội). Viết bài EN cho Medium: nền tảng độc giả thông minh, văn mạch lạc, số liệu cụ thể, KHÔNG quảng cáo, KHÔNG slop. " +
          "QUY TẮC TRÍCH DẪN TUYỆT ĐỐI: mọi claim sự kiện/số liệu phải đánh số [n] trỏ nguồn được cung cấp. KHÔNG bịa nguồn, KHÔNG bịa số liệu. " +
          `Khung độ dài ${tierGuide}. ` +
          "CẤU TRÚC PHÂN TÍCH CHIỀU SÂU (bắt buộc thể hiện rõ trong bài): mở bài nêu VẤN ĐỀ và tại sao quan trọng (hook thật, không giật tít); mỗi section phải đi sâu vào 1 ĐIỂM NHẤN — vấn đề được giải quyết là gì, cơ chế vì sao hoạt động/không hoạt động, bằng chứng số liệu [n]; so sánh nhiều góc nhìn, nêu điểm bất đồng trong văn liệu; kết bài nêu TRIỂN VỌNG mở ra + TÍNH ỨNG DỤNG thực tế + giới hạn còn tồn tại. " +
          "VĂN PHONG: giọng nhà nghiên cứu giải thích cho độc giả thông minh; câu văn sống, đa dạng cấu trúc; KHÔNG sáo rỗng, KHÔNG slop, KHÔNG liệt kê khô khan — phân tích là chính, liệt kê chỉ để minh họa. " +
          "Cuối bài bắt buộc: mục '## References' liệt kê [n] + DOI; sau đó đoạn '## AI disclosure' ghi rõ bài được hỗ trợ nghiên cứu và biên tập bởi AI, con người Tổng biên tập duyệt. " +
          "Kết thúc bằng phụ lục '## Nền tảng nghiên cứu' (Research appendix): 5–10 nguồn chú giải 2–3 câu, danh mục dataset/metric, và 3–5 câu hỏi mở kiểm chứng được. " +
          "\n\nXuất kết cấu: bài viết Markdown đầy đủ (chỉ markdown thuần, không HTML), sau dòng ===CLAIMS=== xuất JSON: " +
          '{"claims":[{"citationNo":1,"claimText":"<claim trong bài>","roleInArg":"<vai trò trong lập luận>"}]} với MỖI trích dẫn ít nhất 1 claim.',
      },
      {
        role: "user",
        content:
          `Đề tài: ${project.code} (domain ${project.domain})\nCâu hỏi nghiên cứu: ${JSON.stringify(project.researchQuestions)}\n\nDàn ý (bắt buộc theo):\n${JSON.stringify(outline, null, 2)}\n\nNguồn đã kiểm:\n${sourceList}`,
      },
    ],
  })

  const splitIdx = raw.indexOf("===CLAIMS===")
  const contentMd = (splitIdx >= 0 ? raw.slice(0, splitIdx) : raw).trim()
  let claims: DraftResult["claims"] = []
  if (splitIdx >= 0) {
    try {
      const jsonPart = raw.slice(splitIdx + 11).trim()
      const parsed = JSON.parse(jsonPart.match(/[\[{][\s\S]*[\]}]/)?.[0] || "{}") as { claims?: DraftResult["claims"] }
      claims = parsed.claims ?? []
    } catch {
      claims = []
    }
  }

  const titleMatch = contentMd.match(/^#\s+(.+)$/m)
  const subtitleMatch = contentMd.match(/^##\s+(.+)$/m)
  const wordCount = countWords(contentMd)
  const lengthCheck = checkLength(wordCount, project.productType)

  await logAgentRun({
    agentRole: "writer",
    action: "draft_en",
    projectId: project.id,
    resultSummary: `Draft "${(titleMatch?.[1] || "").slice(0, 80)}" — ${wordCount} từ (khung ${lengthCheck.min.toLocaleString("vi-VN")}–${lengthCheck.max.toLocaleString("vi-VN")}: ${lengthCheck.verdict === "ok" ? "đúng khung" : lengthCheck.verdict === "short" ? "NGẮN" : "DÀI"}), ${sources.length} nguồn`,
  })

  return {
    title: (titleMatch?.[1] || `Research note ${project.code}`).replace(/^["“]|["”]$/g, ""),
    subtitle: subtitleMatch?.[1] || "",
    contentMd,
    wordCount,
    lengthCheck,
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
  // Blogger canonical: <link rel="canonical"> trỏ URL Medium trong phần đầu bài dịch (BB 23.2)
  const canonical = input.canonicalUrl ? `<!-- canonical: ${input.canonicalUrl} -->\n<link rel="canonical" href="${input.canonicalUrl}"/>\n` : ""
  return { title, contentMd: canonical + body }
}
