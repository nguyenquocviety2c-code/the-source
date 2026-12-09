"use client"
// Màn đăng nhập đơn nhân sự (AUDIT 08/12 — C-01): 1 ô mật khẩu, kiểm bằng
// POST /api/auth/login {"password":…}. Hiện khi GET /api/auth/session trả 401
// hoặc bất kỳ API nào trả 401 (sự kiện "ts-unauthorized" từ api-client).
// Nền sáng academic cùng tông App shell — không phụ thuộc store, tự submit Enter.
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, LockKeyhole, Eye, EyeOff } from "lucide-react"

export function LoginGate({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (busy || !password) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        cache: "no-store",
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setError(data.error || `Đăng nhập thất bại (HTTP ${res.status})`)
        return
      }
      setPassword("")
      onSuccess()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <form
        className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-7 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LockKeyhole className="size-5" aria-hidden />
          </div>
          <div>
            <h1 className="text-base font-semibold leading-tight">The Source</h1>
            <p className="text-xs text-muted-foreground">Đăng nhập quản trị viên (đơn nhân sự)</p>
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ts-login-password" className="text-sm font-medium">
            Mật khẩu
          </label>
          <div className="flex gap-2">
            <Input
              id="ts-login-password"
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              autoComplete="current-password"
              placeholder="Mật khẩu TB"
              aria-label="Mật khẩu"
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0 px-3"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            >
              {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </Button>
          </div>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || !password}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Đăng nhập
        </Button>
      </form>
    </div>
  )
}
