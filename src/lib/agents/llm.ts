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

// tính 1 lệnh gọi vào ngân sách charter (C2); null = job không gắn charter
// FIX 17/11/2026 (vụ RAGS-00 45/40): KIỂM TRA TRẦN TRƯỚC KHI TĂNG — tăng có điều kiện
// nguyên tử bằng đúng 1 câu UPDATE. Bản trước tăng-then-kiểm-tra khiến mọi lần thử
// SAU khi vượt trần (TB bấm Song ngữ / Thử lại ở Cổng 2) vẫn +1 dù KHÔNG có call
// SDK nào chạy → bộ đếm đếm oan leo thang 41→45. Vẫn giữ tính atomic chống 2 call
// song song mất update (fix rà soát 11/2026 trước đó).
export async function chargeLlm(projectId: string | null | undefined): Promise<void> {
  if (!projectId) return
  const charged = await db.$executeRaw`
    UPDATE "Project" SET "llmUsed" = "llmUsed" + 1
    WHERE "id" = ${projectId} AND ("llmBudget" <= 0 OR "llmUsed" < "llmBudget")`
  if (charged === 0) {
    const proj = await db.project.findUnique({
      where: { id: projectId },
      select: { llmUsed: true, llmBudget: true },
    })
    throw new BudgetExceededError(proj?.llmUsed ?? 0, proj?.llmBudget ?? 0)
  }
}

export type LlmCall = {
  messages: LlmMessage[]
  projectId?: string | null
  jsonMode?: boolean
  maxTokens?: number
}

// Phát hiện lỗi VĨNH VIỄN — HẾT QUOTA/hạn mức GLM (chỉ thị TB 25/11: "trừ trường
// hợp hết quota thì không tính"). KHÁC với 429 "Too many requests" (rate-limit tạm
// thời — chờ 1–2 phút gọi lại được): quota cạn thì chờ bao nhiêu cũng không hết —
// retry backoff chỉ làm job dịch treo lâu rồi chết oan. Match cả message tiếng Anh
// lẫn tiếng Trung mà API trả khi cạn hạn mức. Dùng chung: llm() (ném ngay, không
// retry). (29/11: vi-reviewer đã bỏ theo chỉ thị TB — việc này giờ chỉ còn llm()/
// translate job dùng.)
export function isPermanentLlmError(msg: string): boolean {
  return /quota|欠费|arrears|insufficient|balance|billing|额度|配额|usage.?limit|exhausted/i.test(msg)
}

// ── K4 (04/12 — đánh giá kiến trúc) — bộ đếm LLM trong-process (xem ghi chú
// trong llm()). llmStats() trả snapshot cho /api/metrics; reset khi restart.
export const LLM_STATS = {
  bootAt: Date.now(),
  calls: 0,
  ok: 0,
  failed: 0,
  totalMs: 0,
  maxMs: 0,
  lastAt: null as number | null,
}

export type LlmStatsSnapshot = {
  bootAt: number
  calls: number
  ok: number
  failed: number
  totalMs: number
  maxMs: number
  lastAt: number | null
}

export function llmStats(): LlmStatsSnapshot {
  return { ...LLM_STATS }
}

export async function llm(call: LlmCall): Promise<string> {
  await chargeLlm(call.projectId ?? null)
  const zai = await brain()
  // ── K4 (04/12 — đánh giá kiến trúc) — OBSERVABILITY LLM: mỗi lượt gọi llm()
  // đếm + đo wall-time (kể cả backoff retry). PM2 giữ process sống lâu → số liệu
  // "từ lúc boot" có ý nghĩa; restart thì reset (UI ghi đúng nhãn đó). Độ trễ bền
  // theo TỪNG BƯỚC pipeline đã có sẵn trong JobStep (startedAt/finishedAt) —
  // /api/metrics tổng hợp cả hai nguồn. console.log đi vào pm2-out.log để tra cứu.
  const t0 = Date.now()
  LLM_STATS.calls += 1
  LLM_STATS.lastAt = t0
  let succeeded = false
  try {
    // BB 34.1 — retry khi API tạm nghẽn 429 (rate limit): backoff tăng dần,
    // tối đa 7 lần thử. FIX 28/11: bão 429 hôm nay kéo dài >3 phút đã giết chết
    // cả bước review (206s retry hết sạch) lẫn job dịch giữa chừng — nới cửa sổ
    // chịu nghẽn từ ~200s lên ~500s: luồng dài (dịch từng cặp mục, review 3 người)
    // chờ qua bão thay vì chết oan. Quota vĩnh viễn vẫn ném NGAY (check trước).
    // FIX 17/11: lượt chờ đầu rút xuống 5s (đo thực tế: sau ~5s là gọi được lại) —
    // tránh giữ worker 20s vì một cơn nghẽn chớp nhoáng.
    const BACKOFFS = [5000, 15000, 30000, 60000, 90000, 120000, 180000]
    let lastErr: unknown = null
    for (let attempt = 0; attempt <= BACKOFFS.length; attempt++) {
      try {
        // BB 34.2 (25/11 — vụ bài Rescorla-Wagner cụt giữa câu): mặc định SDK cắt
        // output ở trần token thấp → lượt viết CẢ BÀI 1 call đứt giữa câu. Caller
        // viết/ viết lại bài truyền maxTokens cao (16k) — các lượt khác giữ mặc định.
        const completion = await zai.chat.completions.create({
          messages: call.messages.map((m) => ({ role: m.role, content: m.content })),
          ...(call.maxTokens ? { max_tokens: call.maxTokens } : {}),
          thinking: { type: "disabled" },
        })
        const content = completion.choices[0]?.message?.content
        if (!content || content.trim().length === 0) throw new Error("GLM trả lời rỗng")
        succeeded = true
        return content
      } catch (e) {
        const msg = (e as Error).message || ""
        // FIX 25/11 (TB: "trừ trường hợp hết quota thì không tính"): lỗi HẾT QUOTA/
        // hạn mức là vĩnh viễn — ném NGAY không retry (quota message thường kèm mã
        // 429 nhưng phải thắng check transient bên dưới — xét TRƯỚC).
        if (isPermanentLlmError(msg)) {
          throw new Error(`Hết hạn mức/quota GLM — dừng ngay, không thử lại: ${msg}`)
        }
        // FIX 17/11/2026: "GLM trả lời rỗng" cũng là lỗi tạm thời (mô hình nghẽn/thở
        // nhanh) — trước đây ném ngay chết cả luồng dịch giữa chừng (vụ 500 ở giây 48).
        const transient =
          msg.includes("429") || msg.includes("Too many requests") || msg.toLowerCase().includes("timeout") || msg.includes("trả lời rỗng") || msg.includes("502") || msg.includes("503")
        lastErr = e
        if (!transient || attempt === BACKOFFS.length) throw e
        await new Promise((r) => setTimeout(r, BACKOFFS[attempt]))
      }
    }
    throw lastErr
  } finally {
    const ms = Date.now() - t0
    LLM_STATS.totalMs += ms
    LLM_STATS.maxMs = Math.max(LLM_STATS.maxMs, ms)
    if (succeeded) LLM_STATS.ok += 1
    else LLM_STATS.failed += 1
    console.log(`[llm] lượt ${LLM_STATS.calls}: ${ms}ms${succeeded ? "" : " (LỖI)"}`)
  }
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
  // BB 26.1 — FIX 2 lỗi parse:
  // (1) chọn slice theo dấu MỞ XUẤT HIỆN SỚM NHẤT: response {"scores":{...,"fatal":[]},...}
  //     trước đây bị cắt thành "[]" (mảng rỗng parse OK, thử trước) → chấm 0 điểm oan.
  // (2) sửa JSON hỏng: GLM hay trả JSON nén xuống dòng trong code fence, có \n thô
  //     trong chuỗi (invalid) hoặc bị cắt cụt do hết token — tự sửa rồi mới bỏ cuộc.
  const candidates: string[] = []
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) candidates.push(fence[1].trim())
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
    const direct = tryParse<T>(c)
    if (direct !== PARSE_FAIL) return direct
    const repaired = tryParse<T>(repairRawControlChars(c))
    if (repaired !== PARSE_FAIL) return repaired
    // FIX 22/11/2026 (vụ RAGS-01 a2, RAGS-02 rev, RAGS-04 a1 kẹt review): GLM thỉnh
    // thoảng quên dấu nháy MỞ trước key — "c7": 1,c8": 1 — hỏng cả chuỗi. Chèn lại
    // nháy cho key trần đứng ngay sau "," hoặc "{" (chỉ xử lý NGOÀI chuỗi giá trị).
    const quoted = repairUnquotedKeys(repairRawControlChars(c))
    if (quoted) {
      const q = tryParse<T>(quoted)
      if (q !== PARSE_FAIL) return q
      const escaped = escapeInnerQuotes(quoted)
      if (escaped) {
        const e = tryParse<T>(escaped)
        if (e !== PARSE_FAIL) return e
        const closedE = autoCloseJson(escaped)
        if (closedE) {
          const ce = tryParse<T>(closedE)
          if (ce !== PARSE_FAIL) return ce
        }
      }
      const closedQ = autoCloseJson(quoted)
      if (closedQ) {
        const aq = tryParse<T>(closedQ)
        if (aq !== PARSE_FAIL) return aq
      }
    }
    // FIX 22/11 (biến thể 3 — vụ RAGS-02 rev#4): GLM nhúng nháy kép THÔ vào giữa
    // giá trị chuỗi — cơ chế "tại sao RRF hiệu quả" trong… — hỏng parse. Heuristic:
    // đang trong chuỗi, gặp " mà ký tự kế không phải dấu cấu trúc (, } ] :) → là
    // nháy nội dung → escape. Áp cho cả chuỗi gốc (chưa qua repair khác).
    const escaped0 = escapeInnerQuotes(repairRawControlChars(c))
    if (escaped0) {
      const e = tryParse<T>(escaped0)
      if (e !== PARSE_FAIL) return e
      const closedE0 = autoCloseJson(escaped0)
      if (closedE0) {
        const ce = tryParse<T>(closedE0)
        if (ce !== PARSE_FAIL) return ce
      }
    }
    const closed = autoCloseJson(repairRawControlChars(c))
    if (closed) {
      const auto = tryParse<T>(closed)
      if (auto !== PARSE_FAIL) return auto
    }
  }
  // FIX 22/11: khi đã hết cách sửa vẫn fail — ghi FULL raw ra stderr (dev.log) để
  // lần sau bắt đúng biến thể malform mới mà GLM sinh, thay vì mò từ 200 ký tự.
  console.error(`[llm] parse fail — full raw (${trimmed.length} ký tự):\n${trimmed}`)
  throw new Error(`Không parse được JSON từ GLM: ${trimmed.slice(0, 200)}`)
}

// JSON.parse khoan dung — sentinel riêng để phân biệt "parse ra null" và "parse fail"
const PARSE_FAIL = Symbol("parse_fail")
function tryParse<T>(s: string): T | typeof PARSE_FAIL {
  try {
    return JSON.parse(s) as T
  } catch {
    return PARSE_FAIL
  }
}

// Sửa escape: ký tự điều khiển thô (\n \r \t) nằm TRONG chuỗi "..." → thay bằng \\n \\r \\t hợp lệ
function repairRawControlChars(s: string): string {
  let out = ""
  let inStr = false
  let esc = false
  for (const ch of s) {
    if (inStr) {
      if (esc) {
        out += ch
        esc = false
        continue
      }
      if (ch === "\\") {
        out += ch
        esc = true
        continue
      }
      if (ch === '"') {
        inStr = false
        out += ch
        continue
      }
      if (ch === "\n") {
        out += "\\n"
        continue
      }
      if (ch === "\r") {
        out += "\\r"
        continue
      }
      if (ch === "\t") {
        out += "\\t"
        continue
      }
      out += ch
      continue
    }
    if (ch === '"') inStr = true
    out += ch
  }
  return out
}

// Chèn nháy mở cho key trần (GLM quên): "c7": 1,c8": 1 → "c7": 1,"c8": 1.
// Chỉ sửa khi đang NGOÀI chuỗi giá trị (inStr=false) và ngay sau "," hoặc "{" —
// tránh đụng vào chữ similar nằm trong giá trị chuỗi. Trả về null nếu không đổi gì.
function repairUnquotedKeys(s: string): string | null {
  let out = ""
  let inStr = false
  let esc = false
  let changed = false
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (inStr) {
      out += ch
      if (esc) esc = false
      else if (ch === "\\") esc = true
      else if (ch === '"') inStr = false
      i++
      continue
    }
    if (ch === '"') {
      inStr = true
      out += ch
      i++
      continue
    }
    if (ch === "," || ch === "{") {
      // lookahead sau dấu , hoặc { : key trần + nhóng đóng + ":" → chèn nháy mở
      const m = /^(\s*)([A-Za-z_][A-Za-z0-9_\-]*)(\s*")(\s*:)/.exec(s.slice(i + 1))
      if (m) {
        out += ch + m[1] + '"' + m[2] + m[3] + m[4]
        i += 1 + m[0].length
        changed = true
        continue
      }
    }
    out += ch
    i++
  }
  return changed ? out : null
}

// Escape nháy kép THÔ nằm giữa chuỗi giá trị (GLM hay nhúng): "cơ chế "tại sao X" trong"
// → "cơ chế \"tại sao X\" trong". Heuristic: đang trong chuỗi, gặp " mà sau nó (bỏ
// khoảng trắng) KHÔNG phải dấu cấu trúc , } ] : thì đó là nháy nội dung → chèn \.
// Nháy đóng THẬT luôn được theo bởi , } ] hoặc : (nếu là key) — phổ biến ổn trong
// thực tế GLM. Trả về null nếu không đổi gì.
function escapeInnerQuotes(s: string): string | null {
  let out = ""
  let inStr = false
  let esc = false
  let changed = false
  let i = 0
  const isStructural = (ch: string) => ch === "," || ch === "}" || ch === "]" || ch === ":" || ch === ""
  while (i < s.length) {
    const ch = s[i]
    if (inStr) {
      if (esc) {
        out += ch
        esc = false
        i++
        continue
      }
      if (ch === "\\") {
        out += ch
        esc = true
        i++
        continue
      }
      if (ch === '"') {
        // nhìn tiếp: bỏ khoảng trắng, ký tự kế có phải dấu cấu trúc?
        let j = i + 1
        while (j < s.length && /\s/.test(s[j])) j++
        if (isStructural(s[j] ?? "")) {
          inStr = false
          out += ch
        } else {
          out += '\\"'
          changed = true
        }
        i++
        continue
      }
      out += ch
      i++
      continue
    }
    if (ch === '"') {
      inStr = true
      out += ch
      i++
      continue
    }
    out += ch
    i++
  }
  return changed ? out : null
}

// Tự đóng JSON bị cắt cụt (hết token giữa chừng): bỏ chuỗi/key dở dang, thêm đủ } ] theo stack
function autoCloseJson(s: string): string | null {
  const scan = (str: string) => {
    let stack: string[] = []
    let inStr = false
    let esc = false
    for (const ch of str) {
      if (inStr) {
        if (esc) {
          esc = false
          continue
        }
        if (ch === "\\") {
          esc = true
          continue
        }
        if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') {
        inStr = true
        continue
      }
      if (ch === "{") stack.push("}")
      else if (ch === "[") stack.push("]")
      else if (ch === "}" || ch === "]") stack.pop()
    }
    return { stack, inStr }
  }
  let { stack, inStr } = scan(s)
  if (stack.length === 0 && !inStr) return null // không thiếu gì — lỗi kiểu khác
  if (inStr) {
    // đang dở trong chuỗi: cắt từ dấu " mở cuối, gọt cả key dở đằng trước (nếu có)
    let cut = s.slice(0, s.lastIndexOf('"'))
    cut = cut.replace(/:\s*$/, "") // bỏ dấu ":" lơ lửng
    cut = cut.replace(/,\s*"[^"]*"\s*$/, "") // bỏ key dở sau dấu phẩy
    cut = cut.replace(/,\s*$/, "")
    const rescanned = scan(cut)
    if (rescanned.inStr) return null
    stack = rescanned.stack
    if (stack.length === 0) return cut
    return cut + stack.reverse().join("")
  }
  return s + stack.reverse().join("")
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
