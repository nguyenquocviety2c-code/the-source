// Login overlay — chỉ TB (BB 3.7 đơn nhân sự); thay Supabase Auth trong sandbox
"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Lock, LoaderCircle } from "lucide-react"

export function LoginOverlay({ onOk }: { onOk: () => void }) {
  const [password, setPassword] = useState("")
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!password) return
    setBusy(true)
    setErr(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      if (!res.ok) {
        setErr("Sai mật khẩu — thử lại")
        return
      }
      onOk()
    } catch {
      setErr("Lỗi kết nối")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <img src="/logo.png" alt="Logo The Source" className="mx-auto h-14 w-14 rounded-xl mb-4" />
          <h1 className="text-2xl font-bold tracking-tight">The Source</h1>
          <p className="text-sm text-muted-foreground mt-1">Research, Verified</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đăng nhập Tổng biên tập</CardTitle>
            <CardDescription>Dashboard duyệt 3 cổng — chỉ dành cho TB.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              type="password"
              placeholder="Mật khẩu"
              value={password}
              autoFocus
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Button className="w-full" onClick={submit} disabled={busy || !password}>
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Lock className="size-4" />}
              Đăng nhập
            </Button>
            <p className="text-xs text-muted-foreground text-center leading-relaxed">
              Mật khẩu sandbox mặc định: <code className="bg-muted px-1 rounded">thesource2026</code>
              <br />
              (đổi qua biến môi trường <code className="bg-muted px-1 rounded">TB_PASSWORD</code>)
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
