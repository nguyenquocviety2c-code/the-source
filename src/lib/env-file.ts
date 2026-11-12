// THE SOURCE — env-file helper (BB 18.4, 23.3)
// Nạp/ghi biến env vào file .env của sandbox (giữ comment & thứ tự) + cập nhật process.env ngay.
// Khoá không vào DB, không vào repo (BB 3.11) — file .env + .env.local (chmod 600) là kho chính thức.
// Mọi ghi/xoá đều MIRROR sang .env.local (ưu tiên cao hơn .env) — chống sandbox reset .env về git HEAD.
import fs from "fs/promises"
import { readFileSync, statSync, rmSync, writeFileSync } from "fs"
import path from "path"

const ENV_PATH = path.join(process.cwd(), ".env")
const ENV_LOCAL_PATH = path.join(process.cwd(), ".env.local")

// BB 24.7 — sentinel "đã disconnect chủ đích": guard (env-guard.sh) đọc file này
// để phân biệt token bị xoá bởi TB (gỡ kết nối) với env bị daemon revert (lúc đó
// guard phải khôi phục token từ backup — token chỉ có được sau consent của TB).
export const DISCONNECT_SENTINEL = "/tmp/ts-blogger-disconnected"

export async function readEnvFile(): Promise<Record<string, string>> {
  try {
    const text = await fs.readFile(ENV_PATH, "utf-8")
    const out: Record<string, string> = {}
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) out[m[1]] = m[2]
    }
    return out
  } catch {
    return {}
  }
}

// Upsert 1 khoá vào 1 file env (giữ nguyên phần còn lại — comment, dòng trống, thứ tự)
async function upsertEnvFile(filePath: string, key: string, value: string): Promise<void> {
  const text = await fs.readFile(filePath, "utf-8").catch(() => "")
  const lines = text ? text.split("\n") : []
  const re = new RegExp(`^\\s*${key}\\s*=`)
  const idx = lines.findIndex((l) => re.test(l))
  const newLine = `${key}=${value}`
  if (idx >= 0) {
    // giữ comment đuôi dòng cũ (nếu có)
    const oldComment = lines[idx].match(/\s#\s.*$/)?.[0] ?? ""
    lines[idx] = oldComment ? `${newLine} ${oldComment}` : newLine
  } else {
    // chèn vào cuối phần var (sau dòng KEY=VALUE cuối cùng), hoặc append
    const isVarLine = (l: string) => /^\s*[A-Z0-9_]+\s*=/.test(l)
    let lastVar = -1
    for (let i = 0; i < lines.length; i++) if (isVarLine(lines[i])) lastVar = i
    if (lastVar >= 0) lines.splice(lastVar + 1, 0, newLine)
    else {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("")
      lines.push(newLine)
    }
  }
  await fs.writeFile(filePath, lines.join("\n"), "utf-8")
}

export async function upsertEnvVar(key: string, value: string): Promise<void> {
  await upsertEnvFile(ENV_PATH, key, value)
  await upsertEnvFile(ENV_LOCAL_PATH, key, value) // mirror chống reset
  process.env[key] = value
  // BB 24.7 — consent mới luôn huỷ sentinel disconnect (nếu còn) để guard không
  // hiểu nhầm token mới là "đã xoá chủ đích" khi daemon vừa revert env
  if (key === "GOOGLE_REFRESH_TOKEN" && value) {
    try {
      rmSync(DISCONNECT_SENTINEL, { force: true })
    } catch {
      // không đọc/ghi được sentinel — bỏ qua, guard tự suy luận từ env sống
    }
  }
}

// Xoá 1 khoá khỏi .env + .env.local + process.env
async function removeEnvFileVar(filePath: string, key: string): Promise<void> {
  const text = await fs.readFile(filePath, "utf-8").catch(() => "")
  if (!text) return
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, "gm")
  // BB 24.7 — ghi marker rỗng KEY= thay vì xoá hẳn dòng: envVar() hiểu marker
  // này là "đã xoá CHỦ ĐÍCH" và không rơi về process.env cũ từ lúc boot
  await fs.writeFile(filePath, text.replace(re, `${key}=`), "utf-8")
}

export async function removeEnvVar(key: string): Promise<void> {
  await removeEnvFileVar(ENV_PATH, key)
  await removeEnvFileVar(ENV_LOCAL_PATH, key)
  delete process.env[key]
  // BB 24.7 — đánh dấu xoá chủ đích cho watchdog (xem DISCONNECT_SENTINEL)
  if (key === "GOOGLE_REFRESH_TOKEN") {
    try {
      writeFileSync(DISCONNECT_SENTINEL, new Date().toISOString(), "utf-8")
    } catch {
      // bỏ qua — guard vẫn xử lý được theo env sống
    }
  }
}

// ── BB 24.7 — envVar(): FILE là nguồn sự thật cho biến app ghi động ─────────
// Hiện tượng đã gặp (12/11): consent xong token nằm trong .env/.env.local nhưng
// /api/blogger/status vẫn báo "chưa kết nối". Nguyên nhân: Next.js dev nạp .env
// lúc boot (lúc đó key rỗng) và "Reload env" KHÔNG đè key đã tồn tại trong
// process.env (kể cả giá trị rỗng) — route handler ghi process.env lại bị mất
// theo chu kỳ reset worker dev. Vì upsertEnvVar luôn mirror ghi cả 2 file, đọc
// trực tiếp từ file cho giá trị mới nhất, không phụ thuộc vòng đời process.env.
// Thứ tự ưu tiên: .env.local → .env (đúng độ ưu tiên của Next.js) → process.env.
// Marker rỗng KEY= trong file = xoá CHỦ ĐÍCH (disconnect) → undefined ngay,
// không rơi về process.env (token cũ không "hồi sinh" sau khi gỡ kết nối).
const fileCache = new Map<string, { mtimeMs: number; values: Record<string, string> }>()

function readFileVarsSync(filePath: string): Record<string, string> {
  try {
    const mtimeMs = statSync(filePath).mtimeMs
    const hit = fileCache.get(filePath)
    if (hit && hit.mtimeMs === mtimeMs) return hit.values
    const values: Record<string, string> = {}
    for (const line of readFileSync(filePath, "utf-8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) values[m[1]] = m[2]
    }
    fileCache.set(filePath, { mtimeMs, values })
    return values
  } catch {
    return {}
  }
}

export function envVar(key: string): string | undefined {
  const local = readFileVarsSync(ENV_LOCAL_PATH)
  if (key in local) return local[key] || undefined
  const base = readFileVarsSync(ENV_PATH)
  if (key in base) return base[key] || undefined
  return process.env[key] || undefined
}
