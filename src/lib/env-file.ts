// THE SOURCE — env-file helper (BB 18.4, 23.3)
// Nạp/ghi biến env vào file .env của sandbox (giữ comment & thứ tự) + cập nhật process.env ngay.
// Khoá không vào DB, không vào repo (BB 3.11) — file .env + scripts/.env (chmod 600) là kho chính thức.
import fs from "fs/promises"
import path from "path"

const ENV_PATH = path.join(process.cwd(), ".env")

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

// Upsert 1 khoá vào .env (giữ nguyên phần còn lại — comment, dòng trống, thứ tự)
export async function upsertEnvVar(key: string, value: string): Promise<void> {
  const text = await fs.readFile(ENV_PATH, "utf-8").catch(() => "")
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
  await fs.writeFile(ENV_PATH, lines.join("\n"), "utf-8")
  process.env[key] = value
}

// Xoá 1 khoá khỏi .env + process.env
export async function removeEnvVar(key: string): Promise<void> {
  const text = await fs.readFile(ENV_PATH, "utf-8").catch(() => "")
  if (!text) return
  const re = new RegExp(`^\\s*${key}\\s*=.*\\n?`, "gm")
  await fs.writeFile(ENV_PATH, text.replace(re, ""), "utf-8")
  delete process.env[key]
}
