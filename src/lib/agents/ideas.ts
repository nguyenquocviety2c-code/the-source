// MODULE Ý TƯỞNG (TB yêu cầu 16/11/2026) — ngân hàng câu hỏi mở nghiên cứu tiếp theo.
// Thay thế phần "câu hỏi mở" cũ ở cuối bài viết: pipeline trích xuất sau khi viết
// (LLM, 1 call) và ghi về đây; các bài cũ seed bằng parser cơ khí (miễn phí, xác định).
// TB thêm tay qua UI; trạng thái theo dõi vòng đời: new → exploring → converted.
import { db } from "../db"
import { llm, logAgentRun, parseJsonLoose } from "./llm"
import { classifyIdeaField, isIdeaField } from "../idea-field"

export type IdeaDraft = {
  question: string
  context?: string | null
  tags?: string[]
}

export type NewIdea = IdeaDraft & {
  domain: string
  origin: string
  articleId?: string | null
  projectId?: string | null
  status?: string
  field?: string // lĩnh vực cụ thể — caller chỉ định được, không thì heuristic đoán
}

function normQuestion(q: string): string {
  return q.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim()
}

// Ghi danh sách ý tưởng — bỏ question trùng (trong đợt và trong DB)
export async function insertIdeas(ideas: NewIdea[]): Promise<number> {
  const seen = new Set<string>()
  let created = 0
  for (const idea of ideas) {
    const question = idea.question.trim()
    if (question.length < 15) continue // quá ngắn không phải câu hỏi nghiên cứu
    const key = normQuestion(question)
    if (seen.has(key)) continue
    seen.add(key)
    const dup = await db.idea.findFirst({ where: { question: { equals: question } }, select: { id: true } })
    if (dup) continue
    // Phân loại lĩnh vực cụ thể (22/11/2026): heuristic keyword miễn phí trên
    // chính question + context + tags — ý tưởng mới vào kho là có sẵn nhãn field
    // để lọc trong module Ý tưởng ngay, TB đổi tay sau nếu muốn.
    const field = isIdeaField(idea.field)
      ? idea.field
      : classifyIdeaField({ question, context: idea.context ?? null, tags: idea.tags ?? [] })
    await db.idea.create({
      data: {
        question,
        context: idea.context?.trim() || null,
        domain: idea.domain,
        field,
        status: idea.status ?? "new",
        origin: idea.origin,
        articleId: idea.articleId ?? null,
        projectId: idea.projectId ?? null,
        tags: idea.tags && idea.tags.length > 0 ? idea.tags : undefined,
      },
    })
    created++
  }
  return created
}

// ── PARSER CƠ KHÍ (seed bài cũ) ─────────────────────────────────────────────
// Bài cũ kết thúc bằng phụ lục có mục câu hỏi mở với nhiều biến thể heading:
// "**Open Questions for Further Research:**" · "### Open Questions..." ·
// "**Verifiable open questions**" · "**Discussion Questions:**" ·
// "**Open Research Questions:**" — theo sau là danh sách đánh số 1. … 2. …
// Dòng phải bắt đầu bằng heading markdown (#) hoặc in đậm (**) và chứa từ khoá
// questions — cho phép chữ trước/sau từ khoá (vd "for Further Research").
const OPEN_Q_HEADING_RE =
  /^(?:#{2,4}\s|\*\*)[^\n*]*?(?:open questions?|discussion questions?|research questions?)[^\n*]*(?:\*\*)?\s*:?\s*$/im

export function parseOpenQuestionsFromMd(md: string): string[] {
  const headingMatch = md.match(OPEN_Q_HEADING_RE)
  if (!headingMatch || headingMatch.index == null) return []
  const after = md.slice(headingMatch.index + headingMatch[0].length)
  const out: string[] = []
  let current: string | null = null
  const ITEM_RE = /^\s*(?:\d{1,2}[.)]|[-*])\s+(.+)$/
  for (const rawLine of after.split("\n")) {
    const line = rawLine.trim()
    if (!line) {
      // dòng trống: kết thúc item hiện tại nếu đã có mục nào — danh sách đánh số
      // tiêu chuẩn có dòng trống giữa các mục, chỉ bung item khi gặp nội dung khác
      if (current) continue
      if (out.length > 0 && current === null) break // hết danh sách
      continue
    }
    const m = line.match(ITEM_RE)
    if (m) {
      if (current) out.push(current)
      current = m[1].trim()
      if (out.length >= 8) break // an toàn: phụ lục nhiều nhất 5–8 câu
      continue
    }
    // heading mới hoặc chữ thường → hết danh sách
    if (current) {
      if (/^#{1,4}\s/.test(line) || /^\*\*[^*]+\*\*:?\s*$/.test(line)) break
      current += " " + line // dòng nối tiếp của item dài
    } else if (out.length > 0) {
      break
    }
  }
  if (current) out.push(current)
  return out
    .map((q) => q.replace(/\s+/g, " ").trim())
    .filter((q) => q.length >= 15 && q.length <= 600)
}

// ── TRÍCH XUẤT LLM (pipeline bài mới) ───────────────────────────────────────
// 1 call/bài: đọc toàn bộ bài vừa viết, đẻ 3–5 câu hỏi mở TIẾNG VIỆT (giữ thuật
// ngữ tiếng Anh gốc) — đúng tinh thần câu hỏi cũ ở phụ lục nhưng sống trong module.
export async function extractIdeasFromArticle(articleId: string): Promise<number> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    select: {
      id: true,
      title: true,
      contentMd: true,
      projectId: true,
      project: { select: { domain: true } },
    },
  })
  if (!article || !article.contentMd) return 0
  const domain = article.project?.domain ?? "formal"
  const raw = await llm({
    projectId: article.projectId,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là SCOUT của The Source. Đọc bài nghiên cứu vừa hoàn tất và trích xuất 3–5 CÂU HỎI MỞ cho nghiên cứu tiếp theo — đúng phần mà phụ lục bài viết từng chứa, giờ chuyển về module Ý tưởng của hệ thống. " +
          "YÊU CẦU: câu hỏi TIẾNG VIỆT tự nhiên nhưng GIỮ nguyên thuật ngữ tiếng Anh gốc (RAG, rerank, hybrid search…); hỏi 'vì sao / cơ chế nào / điều gì xảy ra nếu / khi nào X tốt hơn Y' — KHÔNG hỏi yes/no, KHÔNG mô tả suông; mỗi câu mở ra ít nhất 1 hướng nghiên cứu kiểm chứng được; câu hỏi KHÔNG được trùng nội dung mà bài đã trả lời xong. " +
          'Xuất DUY NHẤT JSON nén 1 dòng: {"ideas":[{"question":"…","context":"1–2 câu vì sao đáng khai thác","tags":["tag1","tag2"]}]} — tag tiếng Anh viết thường, 1–3 tag.',
      },
      {
        role: "user",
        content: `BÀI: ${article.title}\n\n${article.contentMd.slice(0, 16000)}`,
      },
    ],
  })
  let drafts: IdeaDraft[] = []
  try {
    const parsed = parseJsonLoose<{ ideas?: IdeaDraft[] }>(raw)
    drafts = parsed.ideas ?? []
  } catch {
    drafts = []
  }
  const valid = drafts.filter((d) => typeof d.question === "string")
  if (valid.length === 0) {
    await logAgentRun({
      agentRole: "scout",
      action: "extract_ideas",
      projectId: article.projectId,
      resultSummary: `KHÔNG trích được ý tưởng nào từ "${article.title.slice(0, 60)}" — LLM trả format sai`,
    })
    return 0
  }
  const created = await insertIdeas(
    valid.map((d) => ({
      question: d.question,
      context: d.context ?? null,
      tags: Array.isArray(d.tags) ? d.tags.slice(0, 3).map((t) => String(t).toLowerCase()) : [],
      domain,
      origin: "article",
      articleId: article.id,
      projectId: article.projectId,
    })),
  )
  await logAgentRun({
    agentRole: "scout",
    action: "extract_ideas",
    projectId: article.projectId,
    resultSummary: `"${article.title.slice(0, 60)}" → ${created}/${valid.length} ý tưởng vào module Ý tưởng`,
  })
  return created
}
