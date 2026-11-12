// BỘ NÃO GLM (BB 3.13 — chốt Lượt 14): mọi agent "vào vai" qua z-ai-web-dev-sdk.
// App = kho dữ liệu + UI duyệt; agent chạy ở BACKEND (sandbox native SDK).
// C2 (17.3): llm_budget đếm lệnh gọi — llm_used tăng ATOMIC TRƯỚC mỗi call, vượt trần = dừng pipeline.
import ZAI from "z-ai-web-dev-sdk"
import { Prisma } from "@prisma/client"
import { db } from "../db"
import { uuidv4 } from "../ids"

export type LlmMessage = { role: "user" | "assistant"; content: string }

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null
export async function brain() {
  if (!zaiInstance) {
    zaiInstance = await ZAI.create()
  }
  return zaiInstance
}

export class BudgetExceededError extends Error {
  constructor(public used: number, public budget: number) {
    super(`Vượt trần LLM của charter: ${used}/${budget} lệnh gọi`)
  }
}

// tăng atomic trước call (C2); null = job không gắn charter
export async function chargeLlm(projectId: string | null | undefined): Promise<void> {
  if (!projectId) return
  const p = await db.project.findUnique({ where: { id: projectId } })
  if (!p) return
  const used = (p.llmUsed ?? 0) + 1
  if (p.llmBudget > 0 && used > p.llmBudget) throw new BudgetExceededError(used, p.llmBudget)
  await db.project.update({ where: { id: p.id }, data: { llmUsed: used } })
}

export type LlmCall = {
  messages: LlmMessage[]
  projectId?: string | null
  jsonMode?: boolean
  maxTokens?: number
}

export async function llm({ messages, projectId, jsonMode }: LlmCall): Promise<string> {
  await chargeLlm(projectId ?? null)
  const zai = await brain()
  const completion = await zai.chat.completions.create({
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
    thinking: { type: "disabled" },
  })
  const content = completion.choices[0]?.message?.content
  if (!content || content.trim().length === 0) throw new Error("GLM trả lời rỗng")
  return content
}

// Yêu cầu JSON, bọc parse an toàn (SDK không có response_format → prompt + parse khoan dung)
export async function llmJson<T = Record<string, unknown>>(call: LlmCall): Promise<T> {
  const sep = call.jsonMode ? "" : "\n\nCHỈ trả về JSON hợp lệ, không thêm văn bản nào khác."
  const messages = [...call.messages]
  messages[messages.length - 1] = { role: "user", content: messages[messages.length - 1].content + sep }
  const raw = await llm({ ...call, messages })
  return parseJsonLoose<T>(raw)
}

export function parseJsonLoose<T>(raw: string): T {
  const trimmed = raw.trim()
  const candidates: string[] = []
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) candidates.push(fence[1].trim())
  // BB 26.1 — FIX bug parse: chọn slice theo dấu MỞ XUẤT HIỆN SỚM NHẤT trong chuỗi.
  // Trước đây candidate mảng được thử trước: response {"scores":{...,"fatal":[]},...}
  // bị cắt thành "[]" (parse OK) → cả bài bị hiểu thành mảng rỗng → chấm 0 điểm oan.
  // Quy tắc mới: dấu mở nào xuất hiện sớm hơn thì slice đó được thử trước.
  const first = trimmed.indexOf("{")
  const last = trimmed.lastIndexOf("}")
  const firstArr = trimmed.indexOf("[")
  const lastArr = trimmed.lastIndexOf("]")
  const obj = first >= 0 && last > first ? trimmed.slice(first, last + 1) : null
  const arr = firstArr >= 0 && lastArr > firstArr ? trimmed.slice(firstArr, lastArr + 1) : null
  if (obj && arr) candidates.push(first <= firstArr ? obj : arr)
  else if (obj || arr) candidates.push((obj ?? arr) as string)
  candidates.push(trimmed)
  for (const c of candidates) {
    if (!c) continue
    try {
      return JSON.parse(c) as T
    } catch {
      /* thử tiếp */
    }
  }
  throw new Error(`Không parse được JSON từ GLM: ${trimmed.slice(0, 200)}`)
}

// Agent run — episodic memory (BB 4.10): mọi hành động agent đều ghi vết
export async function logAgentRun(input: {
  agentRole: string
  action: string
  projectId?: string | null
  resultSummary?: string
  lessons?: unknown
}): Promise<string> {
  const run = await db.agentRun.create({
    data: {
      id: uuidv4(),
      agentRole: input.agentRole,
      action: input.action,
      projectId: input.projectId ?? null,
      resultSummary: input.resultSummary?.slice(0, 600),
      lessons: (input.lessons ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  })
  return run.id
}
