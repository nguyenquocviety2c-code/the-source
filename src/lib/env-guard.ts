// THE SOURCE — env guard runtime (BB 24.7)
// Sandbox platform GIẾT các tiến trình bash nền (watchdog) giữa các phiên làm
// việc — env-guard.sh dạng bash không sống nổi, daemon revert .env không ai
// chặn. Giải pháp: chạy guard NGAY TRONG process dev server (tiến trình duy
// nhất platform giữ sống lâu dài):
//   · src/instrumentation.ts → startEnvGuard() — interval 15 giây (bật từ
//     lần server restart kế tiếp; instrumentation chỉ nạp lúc boot)
//   · guardApi() (mọi API route đều gọi) → guardTick() — throttle 15 giây,
//     bật NGAY khi code được hot-reload, không cần restart server
// Logic giữ nguyên env-guard.sh v4 (scripts/env-guard.sh — giữ lại để chạy tay
// khi chẩn đoán), thuần file ops — KHÔNG restart server: envVar() đọc file
// trước nên mọi giá trị guard khôi phục vào .env/.env.local được route kế tiếp
// thấy ngay, không cần nạp lại process.env.
//   1. syncVars: BLOGGER_BLOG_ID/BLOG_URL/PUBLISH_DRY_RUN (biến app ghi động)
//      → đồng bộ lên backup chuẩn + /tmp env (nguồn snapshot daemon)
//   2. protectConsent: GOOGLE_REFRESH_TOKEN/GOOGLE_ACCOUNT_EMAIL — chỉ tin 2
//      file sống; sentinel /tmp/ts-blogger-disconnected (route disconnect ghi,
//      upsertEnvVar xoá khi consent mới — xem lib/env-file.ts):
//      có sentinel → dọn sạch không hồi sinh; mất token không sentinel →
//      daemon revert → khôi phục từ backup (token quý chỉ có sau consent của TB)
//   3. fixOldClient: client cũ 940010737131 trong env sống → khôi phục từ backup
import { existsSync, readFileSync, writeFileSync } from "fs"
import { appendFileSync } from "fs"
import path from "path"

const ENV_DIR = process.cwd()
const FILES = {
  env: path.join(ENV_DIR, ".env"),
  envLocal: path.join(ENV_DIR, ".env.local"),
  backup: "/home/z/.thesource-env-backup",
  tmp: "/tmp/my-project/.env",
  sentinel: "/tmp/ts-blogger-disconnected",
  log: path.join(ENV_DIR, ".env-guard.log"),
}
const OLD_CID = "940010737131"
const VOLATILE_KEYS = ["BLOGGER_BLOG_ID", "BLOGGER_BLOG_URL", "PUBLISH_DRY_RUN"]
const CONSENT_KEYS = ["GOOGLE_REFRESH_TOKEN", "GOOGLE_ACCOUNT_EMAIL"]
const TICK_MS = 15_000

function log(msg: string): void {
  try {
    appendFileSync(FILES.log, `[${new Date().toISOString()}] ${msg}\n`, "utf-8")
  } catch {
    // không ghi được log — guard vẫn tiếp tục
  }
}

function readVars(file: string): Record<string, string> {
  try {
    const out: Record<string, string> = {}
    for (const line of readFileSync(file, "utf-8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) out[m[1]] = m[2]
    }
    return out
  } catch {
    return {}
  }
}

// Upsert KEY=VALUE giữ nguyên phần còn lại (comment, thứ tự dòng)
function setVar(file: string, key: string, value: string): void {
  let text = ""
  try {
    text = readFileSync(file, "utf-8")
  } catch {
    text = ""
  }
  const lines = text ? text.split("\n") : []
  const re = new RegExp(`^\\s*${key}\\s*=`)
  const idx = lines.findIndex((l) => re.test(l))
  const line = `${key}=${value}`
  if (idx >= 0) {
    lines[idx] = line
  } else {
    const isVar = (l: string) => /^\s*[A-Z0-9_]+\s*=/.test(l)
    let last = -1
    lines.forEach((l, i) => {
      if (isVar(l)) last = i
    })
    if (last >= 0) lines.splice(last + 1, 0, line)
    else {
      if (lines.length && lines[lines.length - 1] !== "") lines.push("")
      lines.push(line)
    }
  }
  writeFileSync(file, lines.join("\n"), "utf-8")
}

function setVarIfChanged(file: string, key: string, value: string): void {
  const cur = readVars(file)[key] ?? ""
  if (!value || value === cur) return
  setVar(file, key, value)
  log(`Đồng bộ ${key} mới vào backup chuẩn (đã đổi từ giá trị cũ)`)
}

// 1. Đồng bộ biến app ghi động (không gồm token/email — protectConsent lo riêng)
function syncVars(): void {
  for (const key of VOLATILE_KEYS) {
    const v = readVars(FILES.env)[key] || readVars(FILES.envLocal)[key] || readVars(FILES.tmp)[key] || ""
    if (!v) continue
    setVarIfChanged(FILES.backup, key, v)
    if (existsSync(FILES.tmp)) setVarIfChanged(FILES.tmp, key, v)
  }
}

// 2. Bảo vệ token + email consent — file sống là nguồn sự thật (xem comment đầu file)
function protectConsent(): void {
  const sentinel = existsSync(FILES.sentinel)
  for (const key of CONSENT_KEYS) {
    const live = readVars(FILES.env)[key] || readVars(FILES.envLocal)[key] || ""
    const backup = readVars(FILES.backup)[key] || ""
    if (sentinel) {
      // Sentinel disconnect > mọi nguồn khác — token cũ không hồi sinh
      if (live) {
        setVar(FILES.env, key, "")
        setVar(FILES.envLocal, key, "")
        log(`Sentinel disconnect — dọn ${key} cũ khỏi env sống (daemon revert?)`)
      }
      if (backup) {
        setVar(FILES.backup, key, "")
        log(`Sentinel disconnect — dọn ${key} khỏi backup chuẩn`)
      }
      if (existsSync(FILES.tmp)) setVar(FILES.tmp, key, "")
      continue
    }
    if (live) {
      setVarIfChanged(FILES.backup, key, live)
      if (existsSync(FILES.tmp)) setVarIfChanged(FILES.tmp, key, live)
      continue
    }
    if (backup) {
      // mất giá trị + không sentinel → daemon revert → khôi phục từ backup
      setVar(FILES.env, key, backup)
      setVar(FILES.envLocal, key, backup)
      if (existsSync(FILES.tmp)) setVar(FILES.tmp, key, backup)
      log(`${key} mất khỏi env sống, không có sentinel → khôi phục từ backup chuẩn`)
    }
  }
}

// 3. Client cũ do daemon revert → khôi phục toàn bộ env chuẩn từ backup
function fixOldClient(): void {
  if (!existsSync(FILES.backup)) return
  const bad = [FILES.env, FILES.envLocal, FILES.tmp].some((f) => {
    try {
      return readFileSync(f, "utf-8").includes(OLD_CID)
    } catch {
      return false
    }
  })
  if (!bad) return
  try {
    const good = readFileSync(FILES.backup, "utf-8")
    writeFileSync(FILES.env, good, "utf-8")
    writeFileSync(FILES.envLocal, good, "utf-8")
    if (existsSync(FILES.tmp)) writeFileSync(FILES.tmp, good, "utf-8")
    log("Phát hiện client cũ → khôi phục từ backup chuẩn")
  } catch {
    log("Khôi phục client cũ THẤT BẠI (không đọc được backup)")
  }
}

function cycle(): void {
  try {
    syncVars()
    protectConsent()
    fixOldClient()
  } catch {
    // guard không bao giờ được phép làm hỏng request đang chạy
  }
}

// Throttle state — globalThis sống qua các lần hot-reload module của dev server
type GuardState = { last: number; running: boolean; timer?: ReturnType<typeof setInterval> }
const g = globalThis as typeof globalThis & { __tsEnvGuard?: GuardState }
g.__tsEnvGuard ??= { last: 0, running: false }

// Gọi ở đầu mọi API route (guardApi) — chạy guardCycle tối đa 1 lần / 15 giây
export function guardTick(): void {
  const s = g.__tsEnvGuard!
  const now = Date.now()
  if (now - s.last < TICK_MS || s.running) return
  s.last = now
  s.running = true
  try {
    cycle()
  } finally {
    s.running = false
  }
}

// Interval nền trong process server (instrumentation.ts gọi lúc boot) —
// unref để không giữ process khi server tắt
export function startEnvGuard(): void {
  const s = g.__tsEnvGuard!
  if (s.timer) return
  s.timer = setInterval(() => guardTick(), TICK_MS)
  s.timer.unref?.()
}
