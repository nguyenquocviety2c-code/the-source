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
import { execSync } from "child_process"
import path from "path"

const ENV_DIR = process.cwd()
const FILES = {
  env: path.join(ENV_DIR, ".env"),
  envLocal: path.join(ENV_DIR, ".env.local"),
  // FIX 17/11: backup chuẩn chuyển VÀO project — /home/z/.thesource-env-backup nằm
  // NGOÀI my-project bị sandbox recycle XÓA (đã xảy ra 16–17/11: .env bị ghi về
  // template SQLite DATABASE_URL=file:… → Prisma văng, guard không còn nguồn
  // khôi phục). Trong project thì mọi recycle vẫn giữ nguyên.
  backup: path.join(ENV_DIR, ".env-guard-backup"),
  tmp: "/tmp/my-project/.env",
  sentinel: "/tmp/ts-blogger-disconnected",
  log: path.join(ENV_DIR, ".env-guard.log"),
}
const OLD_CID = "940010737131"
const VOLATILE_KEYS = ["BLOGGER_BLOG_ID", "BLOGGER_BLOG_URL", "PUBLISH_DRY_RUN"]
const CONSENT_KEYS = ["GOOGLE_REFRESH_TOKEN", "GOOGLE_ACCOUNT_EMAIL"]
// FIX rà soát 11/2026: DATABASE_URL là key sống còn (schema prisma = postgresql)
// nhưng KHÔNG được bảo vệ — 13/11/2026 daemon revert .env về 1 dòng SQLite làm
// TOÀN BỘ API văng "URL must start with postgresql://". Giờ guard tự chữa: URL
// thiếu/sai protocol → khôi phục từ backup chuẩn → /tmp snapshot của daemon.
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

// 3. Bảo vệ DATABASE_URL — key sống còn, daemon revert = toàn app văng lỗi Prisma
function protectDatabase(): void {
  const isPostgresUrl = (v: string | undefined) =>
    !!v && (v.startsWith("postgresql://") || v.startsWith("postgres://"))
  const live = readVars(FILES.env).DATABASE_URL || readVars(FILES.envLocal).DATABASE_URL || ""
  if (isPostgresUrl(live)) {
    // sống tốt → gieo vào backup chuẩn (nếu backup chưa có URL postgres) để lượt mất được khôi phục
    const backupUrl = readVars(FILES.backup).DATABASE_URL
    if (!isPostgresUrl(backupUrl)) {
      setVar(FILES.backup, "DATABASE_URL", live)
      log("Gieo DATABASE_URL hợp lệ vào backup chuẩn")
    }
    return
  }
  // mất/sai protocol → khôi phục từ backup chuẩn, rồi từ /tmp snapshot của daemon
  const sources = [FILES.backup, FILES.tmp]
  for (const src of sources) {
    const v = readVars(src).DATABASE_URL
    if (isPostgresUrl(v)) {
      setVar(FILES.env, "DATABASE_URL", v)
      setVar(FILES.envLocal, "DATABASE_URL", v)
      log(`DATABASE_URL sống sai protocol → khôi phục từ ${src === FILES.backup ? "backup chuẩn" : "/tmp snapshot"}`)
      return
    }
  }
  log("DATABASE_URL sai protocol và KHÔNG tìm thấy nguồn khôi phục hợp lệ")
}

// 3b. FIX 24/11 — bảo vệ NIM_API_KEY (provider embed "nim"): mất key sau daemon
// revert → embedTexts() im lặng sink về local-hash → query sai THẾ HỆ vector với
// kho NIM (sự cố 23/11: dense golden sụp 69.3% → 1.3%, tốn 1 ngày mổ xẻ).
// Live có → gieo backup chuẩn; live mất + backup có → khôi phục ngay trong chu kỳ
// 15s (không chờ boot reseed). Muốn XOÁ/ĐỔI key chủ đích: sửa cùng lúc .env,
// .env.local và .env-guard-backup (giống quy ước xoá token consent).
function protectNimKey(): void {
  const live = readVars(FILES.env).NIM_API_KEY || readVars(FILES.envLocal).NIM_API_KEY || ""
  if (live) {
    const backup = readVars(FILES.backup).NIM_API_KEY || ""
    if (live !== backup) {
      setVar(FILES.backup, "NIM_API_KEY", live)
      log("Đồng bộ NIM_API_KEY mới vào backup chuẩn (đã đổi)")
    }
    return
  }
  const backup = readVars(FILES.backup).NIM_API_KEY || ""
  if (backup) {
    setVar(FILES.env, "NIM_API_KEY", backup)
    setVar(FILES.envLocal, "NIM_API_KEY", backup)
    log("NIM_API_KEY mất khỏi env sống → khôi phục từ backup chuẩn")
  }
}

// 4. Client cũ do daemon revert → khôi phục toàn bộ env chuẩn từ backup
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

// 5. FIX rà soát 11/2026 — chữa DATABASE_URL process.env tại boot: shell platform
// export sẵn DATABASE_URL=file:…db/custom.db (SQLite mặc định template), biến env
// CÓ SẴN thắng .env khi Next.js nạp env → Prisma (schema postgresql) văng
// "URL must start with postgresql://" dù .env đúng. instrumentation gọi hàm này
// lúc boot (trước query đầu tiên).
export function fixProcessDatabaseUrl(): void {
  const cur = process.env.DATABASE_URL ?? ""
  if (cur.startsWith("postgresql://") || cur.startsWith("postgres://")) return
  for (const f of [FILES.envLocal, FILES.env]) {
    try {
      const text = readFileSync(f, "utf-8")
      const m = text.match(/^\s*DATABASE_URL\s*=\s*(postgresql:\/\/[^\s]+|postgres:\/\/[^\s]+)\s*$/m)
      if (m) {
        process.env.DATABASE_URL = m[1].trim()
        console.log(`[env-guard boot] DATABASE_URL process.env sai protocol → ghi đè từ ${f}`)
        return
      }
    } catch {
      // file không tồn tại — thử file kế tiếp
    }
  }
  console.log("[env-guard boot] CẢNH BÁO: DATABASE_URL không phải postgres và không tìm thấy URL postgres hợp lệ trong .env/.env.local")
}

// 6. FIX 18/11 — recycle sandbox giờ còn XÓA .env-guard-backup (nằm trong project
// nhưng KHÔNG được git track → bị dọn cùng lúc .env bị revert về template SQLite).
// Khi đó guard không còn nguồn khôi phục nào → server boot với .env hỏng, toàn bộ
// API văng lỗi Prisma, Preview Panel trống. Nguồn sống duy nhất qua recycle là
// scripts/ts-env-restore.sh (file ĐƯỢC track, chứa bộ key chuẩn). Boot mà thiếu
// backup chuẩn (hoặc backup thiếu DATABASE_URL postgres) → chạy script gieo lại
// .env + backup chuẩn TRƯỚC khi guard vận hành. Script idempotent + tôn trọng
// sentinel disconnect /tmp/ts-blogger-disconnected (không hồi sinh token đã rút).
export function ensureDurableSeed(): void {
  const backup = readVars(FILES.backup)
  const backupOk =
    !!backup.DATABASE_URL &&
    (backup.DATABASE_URL.startsWith("postgresql://") || backup.DATABASE_URL.startsWith("postgres://"))
  if (existsSync(FILES.backup) && backupOk) return
  try {
    const script = path.join(ENV_DIR, "scripts", "ts-env-restore.sh")
    if (!existsSync(script)) {
      log("reseed: KHÔNG tìm thấy scripts/ts-env-restore.sh — bỏ qua")
      return
    }
    execSync(`bash ${JSON.stringify(script)}`, { cwd: ENV_DIR, stdio: "pipe", timeout: 15_000 })
    console.log("[env-guard boot] backup chuẩn bị recycle xóa/thiếu → gieo lại từ scripts/ts-env-restore.sh")
    log("reseed: backup chuẩn thiếu → đã chạy ts-env-restore.sh")
  } catch (e) {
    console.log("[env-guard boot] reseed từ ts-env-restore.sh thất bại:", (e as Error).message)
    log(`reseed thất bại: ${(e as Error).message}`)
  }
}

function cycle(): void {
  try {
    syncVars()
    protectConsent()
    protectDatabase()
    protectNimKey()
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
