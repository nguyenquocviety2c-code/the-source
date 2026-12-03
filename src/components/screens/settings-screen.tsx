"use client"
// MÀN: Cài đặt (BB 9.2 + 23.4) — Blogger P4 live · API key · model embed (swap-provider) · rubric · style guide · lịch cron
import { useEffect, useMemo, useState } from "react"
import {
  AlarmClock,
  BookMarked,
  Boxes,
  ChevronDown,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Monitor,
  Palette,
  RotateCcw,
  Scale,
  Search,
  Send,
} from "lucide-react"
import { api, apiPost, apiPut } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { DomainBadge } from "@/components/app/badges"
import { fmtNumber, relTime } from "@/components/app/format"
import type {
  BloggerAuthUrlResponse,
  BloggerBlogInfo,
  BloggerConnectResponse,
  BloggerStatus,
  SearchResponse,
  SettingsResponse,
} from "@/lib/types"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

// ── Danh sách khoá API (chỉ tình trạng — BB 3.11) ─────────────────────────
const KEY_ROWS: { key: keyof SettingsResponse["keys"]; name: string; desc: string; env: string }[] = [
  { key: "githubPat", name: "GitHub PAT", desc: "Đẩy repo + trail audit công khai", env: "GITHUB_PAT" },
  { key: "nim", name: "NVIDIA NIM", desc: "Model embed nemotron khi swap-provider", env: "NIM_API_KEY" },
  { key: "openalex", name: "OpenAlex", desc: "Ngưỡng API nguồn nghiên cứu", env: "OPENALEX_API_KEY" },
  { key: "medium", name: "Medium", desc: "Token xuất bản bản EN", env: "MEDIUM_TOKEN" },
  { key: "google", name: "Google / Blogger", desc: "OAuth2 + refresh token đăng cả 2 bản EN + VI", env: "GOOGLE_CLIENT_ID + GOOGLE_REFRESH_TOKEN" },
  { key: "googleApiKey", name: "Google API key", desc: "Đọc lượt xem Blogger — Google chỉ nhận key cho endpoint pageviews (OAuth bị 403)", env: "GOOGLE_API_KEY" },
]

type IconType = React.ComponentType<{ className?: string }>

function SettingsCard({ icon: Icon, title, desc, children }: { icon: IconType; title: string; desc: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 md:p-4 gap-4">
      <CardHeader className="px-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4.5 text-primary shrink-0" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription className="text-xs">{desc}</CardDescription>
      </CardHeader>
      <CardContent className="px-0">{children}</CardContent>
    </Card>
  )
}

// ── Wizard Blogger: 3 bước mở link Google Cloud (BB 23.4 — TB tự tạo OAuth) ──
const BLOGGER_LINK_STEPS: { title: string; link: string; linkText: string }[] = [
  { title: "Tạo Google Cloud project (miễn phí, không cần thẻ)", link: "https://console.cloud.google.com/projectcreate", linkText: "Mở trang tạo project" },
  { title: "Bật Blogger API v3 cho project", link: "https://console.cloud.google.com/apis/library/blogger.googleapis.com", linkText: "Mở Blogger API v3" },
  { title: "OAuth consent screen: chọn External, thêm email Google của bạn vào Test users", link: "https://console.cloud.google.com/apis/credentials/consent", linkText: "Mở consent screen" },
]

// số tròn đánh dấu bước wizard
function StepNum({ n }: { n: number }) {
  return (
    <span
      className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold tabular-nums text-primary"
      aria-hidden
    >
      {n}
    </span>
  )
}

// link mở thẳng trang Google Cloud kèm icon
function ConsoleLink({ href, text }: { href: string; text: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline">
      {text}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  )
}

// ── Card Blogger — P4 live (BB 23.4): trạng thái · dry-run · wizard OAuth · chọn blog ──
function BloggerCard({ blogger, onReload }: { blogger: BloggerStatus; onReload: () => void }) {
  const { toast } = useToast()
  const [redirectUri, setRedirectUri] = useState("") // origin + /api/blogger/callback — chỉ tính được phía client
  const [clientForm, setClientForm] = useState({ clientId: "", clientSecret: "" })
  const [showSecret, setShowSecret] = useState(false) // con mắt mở/che Client Secret (BB 24.4)
  const [manualInput, setManualInput] = useState("") // URL chứa ?code=… hoặc code trần (chế độ desktop)
  const [blogs, setBlogs] = useState<BloggerBlogInfo[] | null>(null)
  // cờ busy riêng từng nút theo pattern màn
  const [savingClient, setSavingClient] = useState(false)
  const [connectBusy, setConnectBusy] = useState(false)
  const [desktopBusy, setDesktopBusy] = useState(false)
  const [exchanging, setExchanging] = useState(false)
  const [listingBlogs, setListingBlogs] = useState(false)
  const [connectingBlogId, setConnectingBlogId] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)
  const [savingDryRun, setSavingDryRun] = useState(false)
  const [dryRunAsk, setDryRunAsk] = useState<null | "live" | "dry">(null) // dialog xác nhận trước khi đổi dry-run

  useEffect(() => {
    setRedirectUri(window.location.origin + "/api/blogger/callback")
  }, [])

  // Điền sẵn form Bước 5 bằng client ID/secret đang lưu (BB 24.4) — TB cần nhìn thấy
  // trực tiếp cấu hình đang chạy khi tự chẩn đoán lỗi 403; không đè khi TB đang gõ giá trị khác
  useEffect(() => {
    if (!blogger.clientId && !blogger.clientSecret) return
    setClientForm((f) =>
      f.clientId || f.clientSecret ? f : { clientId: blogger.clientId ?? "", clientSecret: blogger.clientSecret ?? "" }
    )
  }, [blogger.clientId, blogger.clientSecret])

  async function copyRedirectUri() {
    try {
      await navigator.clipboard.writeText(redirectUri)
      toast({ title: "Đã sao chép", description: "Dán Redirect URI vào mục Authorized redirect URIs của Google." })
    } catch {
      toast({ title: "Không sao chép được", description: "Trình duyệt chặn clipboard — copy thủ công ô bên cạnh.", variant: "destructive" })
    }
  }

  async function saveClient() {
    setSavingClient(true)
    try {
      const saved = clientForm.clientId.trim()
      await apiPost<{ ok: boolean; hasClient: boolean }>("/api/blogger/setup", {
        clientId: saved,
        clientSecret: clientForm.clientSecret.trim(),
      })
      const short = saved.replace(/\.apps\.googleusercontent\.com$/, "")
      const masked = short.length <= 24 ? short : `${short.slice(0, 17)}…${short.slice(-6)}`
      toast({
        title: "Đã lưu OAuth client",
        description: `Client ID ${masked} đã nạp vào hệ thống — chỉ còn Bước 6 “Kết nối Google”.`,
      })
      setClientForm((f) => ({ clientId: saved, clientSecret: f.clientSecret.trim() })) // giữ điền sẵn giá trị vừa lưu (BB 24.4)
      onReload()
    } catch (e) {
      toast({ title: "Không lưu được OAuth client", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSavingClient(false)
    }
  }

  async function startGoogleConnect() {
    setConnectBusy(true)
    try {
      const r = await api<BloggerAuthUrlResponse>(
        `/api/blogger/auth-url?mode=web&origin=${encodeURIComponent(window.location.origin)}`,
      )
      // BB 24.5: Google cấm nhúng iframe (X-Frame-Options: DENY) — preview panel là
      // iframe, điều hướng thẳng sẽ bị Chrome chặn trắng trang (lỗi "403" TB từng gặp).
      // Mở tab MỚI top-level: chọn tài khoản → consent → Google redirect về callback
      // → tab tự nạp lại preview (opener) và tự đóng (page.tsx xử lý ?blogger=ok).
      const win = window.open(r.url, "_blank")
      if (!win) {
        toast({
          title: "Trình duyệt chặn cửa sổ bật lên",
          description: "Bật cho phép pop-up cho trang preview rồi bấm Kết nối Google lại.",
          variant: "destructive",
        })
        return
      }
    } catch (e) {
      toast({ title: "Không tạo được liên kết Google", description: (e as Error).message, variant: "destructive" })
    } finally {
      setConnectBusy(false) // trang không rời đi nữa — nút luôn sẵn sàng cho lượt bấm lại
    }
  }

  async function openDesktopAuth() {
    setDesktopBusy(true)
    try {
      const r = await api<BloggerAuthUrlResponse>("/api/blogger/auth-url?mode=desktop")
      window.open(r.url, "_blank")
    } catch (e) {
      toast({ title: "Không mở được trang xác thực", description: (e as Error).message, variant: "destructive" })
    } finally {
      setDesktopBusy(false)
    }
  }

  async function exchangeManualCode() {
    const input = manualInput.trim()
    if (!input) return
    setExchanging(true)
    try {
      const r = await apiPost<BloggerConnectResponse>("/api/blogger/exchange-code", { input })
      toast({ title: "Đã kết nối Google", description: r.accountEmail ? `Tài khoản: ${r.accountEmail}` : "Tiếp tục: chọn blog bên dưới." })
      setManualInput("")
      onReload()
    } catch (e) {
      toast({ title: "Trao đổi mã thất bại", description: (e as Error).message, variant: "destructive" })
    } finally {
      setExchanging(false)
    }
  }

  async function listMyBlogs() {
    setListingBlogs(true)
    try {
      const r = await api<{ blogs: BloggerBlogInfo[] }>("/api/blogger/blogs")
      setBlogs(r.blogs)
      if (r.blogs.length === 0) {
        toast({
          title: "Chưa có blog nào",
          description:
            "Tài khoản Google vừa consent không sở hữu blog nào. Muốn dùng gmail khác: thêm nó làm tác giả của thesource-x trong Blogger → Cài đặt → Quyền, rồi kết nối lại bằng gmail đó.",
        })
      }
    } catch (e) {
      toast({ title: "Không liệt kê được blog", description: (e as Error).message, variant: "destructive" })
    } finally {
      setListingBlogs(false)
    }
  }

  async function pickBlog(id: string) {
    setConnectingBlogId(id)
    try {
      const r = await apiPost<BloggerConnectResponse>("/api/blogger/connect", { blogId: id })
      toast({ title: "Đã chọn blog", description: r.blogUrl })
      setBlogs(null)
      onReload()
    } catch (e) {
      toast({ title: "Không chọn được blog", description: (e as Error).message, variant: "destructive" })
    } finally {
      setConnectingBlogId(null)
    }
  }

  async function disconnectBlogger() {
    setDisconnecting(true)
    try {
      await apiPost<{ ok: boolean }>("/api/blogger/disconnect", {})
      toast({ title: "Đã gỡ kết nối", description: "Refresh token đã xoá — cần consent lại để tiếp tục đăng." })
      setBlogs(null)
      onReload()
    } catch (e) {
      toast({ title: "Không gỡ được kết nối", description: (e as Error).message, variant: "destructive" })
    } finally {
      setDisconnecting(false)
    }
  }

  async function applyDryRun(next: boolean) {
    setSavingDryRun(true)
    try {
      await apiPut("/api/settings", { publishDryRun: next })
      toast({
        title: next ? "Đã bật dry-run" : "Đã BẬT đăng thật",
        description: next
          ? "Pipeline chỉ render outbox local, không đăng lên Blogger."
          : "Bài được duyệt Cổng 2 sẽ tự động đăng lên thesource-x.blogspot.com thật.",
      })
      onReload()
    } catch (e) {
      toast({ title: "Không đổi được chế độ", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSavingDryRun(false)
      setDryRunAsk(null)
    }
  }

  // BB 24.7 — email tài khoản đang kết nối: ưu tiên giá trị kiểm định live (đọc
  // trực tiếp từ token khi có scope email), fallback env lưu sau consent
  const connectedEmail = blogger.live?.email || blogger.accountEmail || null

  return (
    <SettingsCard
      icon={Send}
      title="Xuất bản Blogger — P4 live"
      desc="Wizard TB tự tạo Google Cloud OAuth → chọn blog thesource-x → bài duyệt Cổng 2 tự đăng bản VN."
    >
      <div className="space-y-3">
        {/* Hàng trạng thái: blogUrl · blogId · tình trạng kết nối */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="max-w-full">
            <a href={blogger.blogUrl} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 hover:text-primary">
              <ExternalLink className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{blogger.blogUrl}</span>
            </a>
          </Badge>
          <Badge variant="outline" className="text-muted-foreground">
            {blogger.blogId ? `ID ${blogger.blogId}` : "Chưa có blog ID"}
          </Badge>
          {blogger.connected ? (
            <Badge variant="outline" className="max-w-full border-chart-2/40 bg-chart-2/10 text-chart-2">
              <span className="truncate">Đã kết nối — {connectedEmail || "email chưa xác định"}</span>
            </Badge>
          ) : blogger.hasClient ? (
            <Badge variant="outline" className="border-chart-3/40 bg-chart-3/15 text-chart-4">Có OAuth client — chưa consent</Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">Chưa cấu hình</Badge>
          )}
        </div>

        {/* BB 24.7 — xác minh trực tiếp bằng token: còn sống? tài khoản nào? có quyền blog đích? */}
        {blogger.connected && blogger.live?.ok && blogger.live.blogAccess === "ok" && (
          <p className="text-xs leading-relaxed text-chart-2">
            Đã xác minh trực tiếp bằng token: còn hoạt động — tài khoản{" "}
            <span className="font-medium">{connectedEmail || "(email chưa xác định)"}</span> có quyền truy cập blog đích
            {blogger.live.blogPosts != null ? ` (${fmtNumber(blogger.live.blogPosts)} bài)` : ""}.
          </p>
        )}
        {blogger.connected && blogger.live?.ok && blogger.live.blogAccess === "no-access" && (
          <Alert variant="destructive" className="text-xs">
            <AlertDescription className="space-y-1">
              <p className="text-sm font-medium">Token hợp lệ nhưng tài khoản này KHÔNG có quyền với blog đích.</p>
              <p className="leading-relaxed">
                Google xác nhận token còn hoạt động, nhưng tài khoản
                {connectedEmail ? ` (${connectedEmail})` : " này"} chỉ nhìn thấy {blogger.live.blogsCount} blog và không
                thấy thesource-x. Nếu đây là gmail được mời làm tác giả: mở hộp thư gmail đó, tìm thư mời từ Blogger
                (“Xin mời tham gia blog”) và bấm <strong>Chấp nhận lời mời</strong> — lời mời chưa được chấp nhận thì Google
                vẫn coi như chưa có quyền. Sau đó bấm <strong>Kết nối lại / đổi tài khoản Google</strong>; hoặc consent bằng
                tài khoản chủ blog.
              </p>
            </AlertDescription>
          </Alert>
        )}
        {blogger.connected && blogger.live && !blogger.live.ok && (
          <Alert variant="destructive" className="text-xs">
            <AlertDescription>
              <p className="leading-relaxed">
                Refresh token hết hiệu lực{blogger.live.error ? ` (${blogger.live.error})` : ""} — bấm Kết nối lại / đổi
                tài khoản Google để consent mới.
              </p>
            </AlertDescription>
          </Alert>
        )}
        {blogger.connected && blogger.live?.ok && !blogger.live.hasEmailScope && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Chưa đọc được email tài khoản (lần kết nối trước chưa xin quyền email) — bấm “Kết nối lại / đổi tài khoản
            Google” bên dưới: Google chỉ hỏi thêm quyền email, không hỏi lại quyền Blogger, xong app hiển thị tài khoản ngay.
          </p>
        )}
        {blogger.connected && (
          <Button variant="outline" className="h-9" onClick={startGoogleConnect} disabled={!blogger.hasClient || connectBusy}>
            {connectBusy && <Loader2 className="size-4 animate-spin" aria-hidden />} Kết nối lại / đổi tài khoản Google
          </Button>
        )}

        {/* Hàng dry-run (BB 13.7): tắt = ĐĂNG THẬT — phải qua AlertDialog xác nhận */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5">
          <Switch
            id="blogger-dry-run"
            checked={blogger.dryRun}
            disabled={savingDryRun}
            onCheckedChange={(c) => setDryRunAsk(c ? "dry" : "live")}
            aria-label="Dry-run: chỉ render outbox local, không đăng thật"
          />
          <Label htmlFor="blogger-dry-run" className="min-w-0 flex-1 text-xs leading-relaxed">
            Dry-run (chỉ render outbox local, không đăng thật)
          </Label>
          <Badge
            variant="outline"
            className={
              blogger.dryRun
                ? "border-chart-3/50 bg-chart-3/15 text-chart-4"
                : "border-chart-2/40 bg-chart-2/10 text-chart-2"
            }
          >
            {blogger.dryRun ? "Dry-run ON" : "ĐĂNG THẬT"}
          </Badge>
        </div>
        {blogger.dryRun && (
          <Alert className="text-xs">
            <AlertDescription>
              <p>Đang dry-run — bài được duyệt Cổng 2 chỉ ghi outbox local, chưa lên Blogger. Tắt switch để bật đăng thật (BB 13.7).</p>
            </AlertDescription>
          </Alert>
        )}

        {/* Chưa consent — wizard 6 bước TB tự tạo Google Cloud OAuth */}
        {!blogger.connected && (
          <div className="space-y-3 border-t pt-3">
            {blogger.hasClient && (
              <p className="text-xs font-medium text-chart-4">
                Đã lưu OAuth client: <span className="font-mono">{blogger.clientIdMasked ?? "—"}</span> — chỉ còn Bước 6
                “Kết nối Google”.
              </p>
            )}
            <ol className="space-y-3">
              {BLOGGER_LINK_STEPS.map((s, i) => (
                <li key={s.link} className="flex items-start gap-3">
                  <StepNum n={i + 1} />
                  <p className="min-w-0 flex-1 text-sm leading-relaxed">
                    {s.title}. <ConsoleLink href={s.link} text={s.linkText} />
                  </p>
                </li>
              ))}
              <li className="flex items-start gap-3">
                <StepNum n={4} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm leading-relaxed">
                    Tạo OAuth Client ID loại <strong>Web application</strong>. Ô dưới đây app <strong>tự điền sẵn</strong> (chỉ đọc —
                    không cần gõ gì trong app): bấm <strong>Sao chép</strong> rồi dán sang Google Cloud Console → OAuth client của bạn →
                    mục <em>Authorized redirect URIs</em> → <strong>Save</strong>. Chưa đăng ký URI này bên Google thì bước "Kết nối
                    Google" sẽ bị Google chặn (redirect_uri_mismatch).{" "}
                    <ConsoleLink href="https://console.cloud.google.com/apis/credentials" text="Mở trang Credentials" />
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      readOnly
                      value={redirectUri}
                      placeholder="…"
                      onFocus={(e) => e.currentTarget.select()}
                      className="h-9 min-w-0 flex-1 font-mono text-xs"
                      aria-label="Redirect URI cần đăng ký với Google"
                    />
                    <Button variant="outline" className="h-9 shrink-0" onClick={copyRedirectUri} disabled={!redirectUri}>
                      <Copy className="size-4" aria-hidden /> Sao chép
                    </Button>
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <StepNum n={5} />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-sm leading-relaxed">
                    Client ID + Client Secret — <strong>đã điền sẵn cấu hình đang lưu</strong> (bấm con mắt để xem
                    secret); chỉ bấm Lưu khi thay đổi sang client khác:
                  </p>
                  <Input
                    placeholder="Client ID — dạng xxx.apps.googleusercontent.com"
                    value={clientForm.clientId}
                    onChange={(e) => setClientForm((f) => ({ ...f, clientId: e.target.value }))}
                    className="h-9 font-mono text-xs"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Google OAuth Client ID"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type={showSecret ? "text" : "password"}
                      placeholder="Client Secret"
                      value={clientForm.clientSecret}
                      onChange={(e) => setClientForm((f) => ({ ...f, clientSecret: e.target.value }))}
                      className="h-9 min-w-0 flex-1 font-mono text-xs"
                      autoComplete="off"
                      aria-label="Google OAuth Client Secret"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 shrink-0"
                      onClick={() => setShowSecret((v) => !v)}
                      aria-label={showSecret ? "Ẩn Client Secret" : "Hiện Client Secret"}
                      title={showSecret ? "Ẩn secret" : "Hiện secret"}
                    >
                      {showSecret ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </Button>
                  </div>
                  <Button
                    variant="outline"
                    className="h-9"
                    onClick={saveClient}
                    disabled={savingClient || !clientForm.clientId.trim() || !clientForm.clientSecret.trim()}
                  >
                    {savingClient && <Loader2 className="size-4 animate-spin" aria-hidden />} Lưu OAuth client
                  </Button>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <StepNum n={6} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm leading-relaxed">
                    Kết nối Google — Google sẽ mở trong <strong>tab mới</strong> (Google cấm chạy consent trong khung
                    preview): chọn tài khoản chủ blog → bấm Cho phép → tab tự đóng, preview cập nhật trạng thái:
                  </p>
                  <Button className="h-9" onClick={startGoogleConnect} disabled={!blogger.hasClient || connectBusy}>
                    {connectBusy && <Loader2 className="size-4 animate-spin" aria-hidden />} Kết nối Google
                  </Button>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Nếu Google hiện cảnh báo “Google hasn't verified this app”: bấm Advanced → “Go to … (unsafe)” rồi tiếp tục — bình
                    thường với app cá nhân chưa xác minh.
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Dùng tài khoản nào? Bất kỳ gmail nào cũng kết nối được (app đang In production), nhưng app chỉ liệt kê blog mà
                    tài khoản đó là <strong>chủ hoặc tác giả</strong> — muốn consent bằng gmail khác thì trước hết thêm gmail đó làm
                    tác giả blog thesource-x (Blogger → Cài đặt → Quyền → Thêm tác giả).
                  </p>
                  <div className="space-y-1 rounded-md border bg-muted/40 p-2 text-xs leading-relaxed text-muted-foreground">
                    <p className="font-medium text-foreground">Lỗi trên trang Google? Đối chiếu dòng “Error:”:</p>
                    <p>
                      • <span className="font-mono">org_internal</span> — Audience đang là Internal → mở{" "}
                      <ConsoleLink href="https://console.cloud.google.com/auth/audience" text="Audience" /> → đổi Audience
                      type sang <strong>External</strong> → Push, rồi bấm Kết nối Google lại.
                    </p>
                    <p>
                      • <span className="font-mono">access_denied</span> — app đang Testing mà email này chưa được thêm → thêm
                      email của bạn vào{" "}
                      <ConsoleLink href="https://console.cloud.google.com/auth/audience" text="Test users" /> HOẶC bấm{" "}
                      <strong>Publish app</strong> (In production), rồi kết nối lại.
                    </p>
                    <p>
                      • <span className="font-mono">redirect_uri_mismatch</span> — Redirect URI app gửi chưa đăng ký → copy ô
                      Redirect URI ở Bước 4, dán vào <strong>Authorized redirect URIs</strong> trong{" "}
                      <ConsoleLink href="https://console.cloud.google.com/client" text="Clients" /> của đúng project, chờ vài
                      phút rồi thử lại.
                    </p>
                    <p>
                      • Bất kỳ tài khoản nào cũng kết nối được — nhưng chỉ chủ/tác giả của thesource-x mới đăng được
                      bài (mời thêm gmail khác tại Blogger → Cài đặt → Quyền; người được mời phải{" "}
                      <strong>chấp nhận lời mời</strong> trong email trước khi kết nối).
                    </p>
                  </div>
                </div>
              </li>
            </ol>

            {/* Fallback: consent kiểu Desktop app rồi dán URL code thủ công */}
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" className="group h-9 w-full justify-start px-2 text-muted-foreground hover:text-foreground sm:w-auto">
                  <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                  Không chuyển hướng được? Dùng chế độ Desktop app
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-2 pt-1">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Tạo thêm OAuth client loại <strong>Desktop app</strong> (không cần redirect URI), bấm nút bên dưới rồi đồng ý trên trang
                  Google. Trình duyệt sẽ rơi vào trang lỗi localhost — đó là điều mong đợi: copy nguyên URL trên thanh địa chỉ (chứa{" "}
                  <span className="font-mono">?code=…</span>) và dán vào ô dưới.
                </p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Cần đăng ký thêm URI <span className="font-mono">http://localhost:3000/api/blogger/callback</span> trong Google Console
                  (Authorized redirect URIs) để dùng chế độ này.
                </p>
                <Button variant="outline" className="h-9" onClick={openDesktopAuth} disabled={!blogger.hasClient || desktopBusy}>
                  {desktopBusy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  <Monitor className="size-4" aria-hidden /> Mở trang xác thực (Desktop)
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Dán nguyên URL chứa ?code=… hoặc code trần"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    className="h-9 min-w-0 flex-1 font-mono text-xs"
                    aria-label="URL hoặc mã authorization lấy từ trang lỗi localhost"
                  />
                  <Button className="h-9 shrink-0" onClick={exchangeManualCode} disabled={exchanging || !manualInput.trim()}>
                    {exchanging && <Loader2 className="size-4 animate-spin" aria-hidden />} Trao đổi mã
                  </Button>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        )}

        {/* Đã consent nhưng chưa live-ready — chọn blog đích */}
        {blogger.connected && !blogger.liveReady && (
          <div className="space-y-3 border-t pt-3">
            <p className="text-xs text-muted-foreground">
              Google đã consent — chọn blog đích để pipeline đăng bản VN (live-ready cần đủ: blog ID + dry-run tắt).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button className="h-9" onClick={listMyBlogs} disabled={listingBlogs}>
                {listingBlogs && <Loader2 className="size-4 animate-spin" aria-hidden />} Liệt kê blog của tôi
              </Button>
              <Button
                variant="outline"
                className="h-9 text-destructive hover:text-destructive"
                onClick={disconnectBlogger}
                disabled={disconnecting}
              >
                {disconnecting && <Loader2 className="size-4 animate-spin" aria-hidden />} Gỡ kết nối
              </Button>
            </div>
            {blogs && blogs.length === 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Tài khoản Google này chưa thấy blog nào. Nếu gmail đó vừa được mời làm tác giả: kiểm tra hộp thư của
                nó, mở thư mời từ Blogger và bấm <strong>Chấp nhận lời mời</strong> rồi liệt kê lại; hoặc kết nối bằng
                tài khoản chủ blog thesource-x.
              </p>
            )}
            {blogs && blogs.length > 0 && (
              <ul className="space-y-2">
                {blogs.map((b) => {
                  const isSource = b.url.toLowerCase().includes("thesource-x")
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{b.name}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {b.url}
                          {typeof b.postsCount === "number" ? ` · ${fmtNumber(b.postsCount)} bài` : ""}
                        </div>
                      </div>
                      <Button
                        variant={isSource ? "default" : "outline"}
                        className="h-9 shrink-0"
                        onClick={() => pickBlog(b.id)}
                        disabled={connectingBlogId !== null}
                        aria-label={`Dùng blog ${b.name} (${b.url})`}
                      >
                        {connectingBlogId === b.id && <Loader2 className="size-4 animate-spin" aria-hidden />}
                        Dùng blog này
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}

        {/* live-ready — pipeline đăng thật */}
        {blogger.liveReady && (
          <Alert className="border-chart-2/40 bg-chart-2/10">
            <AlertDescription className="text-chart-2">
              <p className="text-sm font-medium">✅ Sẵn sàng đăng thật: TB duyệt Cổng 2 → pipeline tự dịch VN + đăng Blogger ngay.</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2 h-9 bg-transparent text-destructive hover:text-destructive"
                onClick={disconnectBlogger}
                disabled={disconnecting}
              >
                {disconnecting && <Loader2 className="size-4 animate-spin" aria-hidden />} Gỡ kết nối
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* AlertDialog xác nhận đổi dry-run — tắt dry-run là hành vi nguy hiểm (BB 13.7) */}
        <AlertDialog open={dryRunAsk !== null} onOpenChange={(o) => { if (!o) setDryRunAsk(null) }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{dryRunAsk === "live" ? "Bật ĐĂNG THẬT lên Blogger?" : "Bật lại dry-run?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {dryRunAsk === "live"
                  ? "Bài được duyệt Cổng 2 sẽ tự động đăng lên thesource-x.blogspot.com thật. Chỉ xác nhận khi đã kết nối đúng blog."
                  : "Pipeline sẽ chỉ render outbox local, không đăng thật — an toàn để thử nghiệm."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Huỷ</AlertDialogCancel>
              <AlertDialogAction
                className={dryRunAsk === "live" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
                onClick={() => void applyDryRun(dryRunAsk === "live" ? false : true)}
              >
                Xác nhận
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </SettingsCard>
  )
}

// ── Card Giao diện Blogger — theme "Academic Reader" song ngữ (BB 29) ──────
// TB dán theme qua Blogger → Chủ đề → Chỉnh sửa HTML (Blogger API không có
// endpoint sửa theme) — app soạn sẵn XML + trang Giới thiệu, TB chỉ tải/dán.
function BloggerThemeCard() {
  const { toast } = useToast()
  const [busy, setBusy] = useState<"" | "theme" | "about">("")

  const copyStatic = async (url: string, what: string) => {
    setBusy(url.includes("theme") ? "theme" : "about")
    try {
      const text = await fetch(url).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.text()
      })
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        // fallback trình duyệt chặn clipboard — textarea ẩn + execCommand
        const ta = document.createElement("textarea")
        ta.value = text
        ta.style.position = "fixed"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.select()
        document.execCommand("copy")
        document.body.removeChild(ta)
      }
      toast({ title: `Đã sao chép ${what}`, description: "Dán (Ctrl+V) sang tab Blogger vừa mở." })
    } catch (e) {
      toast({ title: `Không sao chép được ${what}`, description: (e as Error).message, variant: "destructive" })
    } finally {
      setBusy("")
    }
  }

  return (
    <SettingsCard
      icon={Palette}
      title="Giao diện Blogger — theme song ngữ + 4 tab lĩnh vực"
      desc="Theme “THE SOURCE”: 2 chế độ xem English / Tiếng Việt (toàn bộ giao diện đổi theo ngôn ngữ), 4 tab lĩnh vực — Khoa học xã hội · Khoa học sự sống · Khoa học ứng dụng · Khoa học máy tính & AI — thanh chuyển ngôn ngữ trên từng bài, khung đọc tối ưu, tự tương thích chế độ tối. Từ v10: tab lĩnh vực đứng hàng riêng, không còn bị nút Theo dõi / EN–VI che."  // TB 03/12
    >
      <div className="space-y-3">
        {/* Xem trước thiết kế — mô phỏng thu nhỏ bằng đúng bảng màu theme (v10: nav 2 hàng) */}
        <div className="overflow-hidden rounded-lg border" aria-label="Xem trước thiết kế theme">
          <div className="bg-[#faf9f4] px-3 pb-2 pt-3 text-center">
            <div className="text-[8px] font-bold uppercase tracking-[0.24em] text-[#1e9e63]">Tạp chí nghiên cứu song ngữ</div>
            <div className="mt-0.5 font-serif text-[13px] font-bold tracking-wide text-[#1f2a24]">THE SOURCE</div>
          </div>
          <div className="border-y border-[#e0dccf] bg-[#faf9f4]">
            {/* Hàng 1: tabs lĩnh vực — hàng riêng (v10) */}
            <div className="relative overflow-hidden">
              <div className="flex items-center gap-0.5 px-3 py-1.5 text-[8px] font-bold uppercase tracking-wider text-[#6b675f]">
                <span className="border-b-2 border-[#1e9e63] px-1.5 py-1 text-[#136b45]">Trang chủ</span>
                <span className="px-1.5 py-1">KHXH</span>
                <span className="px-1.5 py-1">KH sự sống</span>
                <span className="px-1.5 py-1">KH ứng dụng</span>
                <span className="px-1.5 py-1">KH máy tính &amp; AI</span>
                <span className="px-1.5 py-1">Giới thiệu</span>
                <span className="pointer-events-none absolute right-0 top-0 h-full w-6 bg-gradient-to-r from-transparent to-[#faf9f4]" />
              </div>
            </div>
            {/* Hàng 2: tìm kiếm + Theo dõi + EN/VI (v10) */}
            <div className="flex items-center gap-1.5 border-t border-[#eceae2] px-3 py-1.5">
              <span className="h-4 flex-1 rounded-full border border-[#cfc9bd] bg-white px-2 text-[8px] leading-4 text-[#8a8480]">Tìm bài viết…</span>
              <span className="rounded-full bg-[#1e9e63] px-2 py-0.5 text-[8px] font-bold text-white">+ Theo dõi</span>
              <span className="inline-flex overflow-hidden rounded-full border border-[#cfc9bd] bg-white text-[8px] font-bold">
                <span className="px-1.5 py-0.5 text-[#8a8480]">EN</span>
                <span className="border-l border-[#cfc9bd] bg-[#1e9e63] px-1.5 py-0.5 text-white">VI</span>
              </span>
            </div>
          </div>
          <div className="space-y-2 bg-[#faf9f4] p-3">
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#bfe3cf] bg-[#e9f6ef] px-2 py-1 text-[9px] font-semibold text-[#136b45]">
              <span className="uppercase tracking-wider opacity-80">Ngôn ngữ</span>
              <span className="border-b border-[#1e9e63]">Đọc bài này bằng tiếng Việt →</span>
            </div>
            <div className="rounded-lg border border-[#e7e4d9] bg-white p-2.5 shadow-sm">
              <p className="font-serif text-[12px] font-bold leading-snug text-[#1f2a24]">Học máy thực sự thay đổi những gì trong phương pháp nghiên cứu…</p>
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full rounded bg-[#e7e4d9]" />
                <div className="h-1.5 w-11/12 rounded bg-[#e7e4d9]" />
                <div className="h-1.5 w-4/5 rounded bg-[#e7e4d9]" />
              </div>
              <span className="mt-1.5 inline-block border-b-2 border-[#1e9e63] text-[9px] font-semibold text-[#136b45]">Đọc tiếp →</span>
            </div>
          </div>
          <div className="bg-[#136b45] px-3 py-1.5 text-[8px] tracking-wide text-white/80">THE SOURCE · Vận hành trên nền tảng Blogger</div>
        </div>

        <ol className="space-y-2.5">
          <li className="flex items-start gap-2.5">
            <StepNum n={1} />
            <p className="min-w-0 flex-1 text-xs leading-relaxed">
              Tải file theme về máy (hoặc bấm “Sao chép theme”) — file <span className="font-mono">blogger-theme.xml</span> (v10) đã có sẵn đầy đủ widget hiển thị bài đăng, 2 chế độ xem ngôn ngữ, 4 tab lĩnh vực, thanh chuyển ngôn ngữ, khung bình luận cho khách, nút Theo dõi và <strong>thanh điều hướng 2 hàng sửa lỗi tab bị che</strong> (TB 03/12).
              <strong className="text-foreground"> Quan trọng:</strong> phải dán ĐẦY ĐỦ file này đè lên toàn bộ HTML cũ (Ctrl+A chọn hết trước khi dán) thì theme mới có hiệu lực và bài vẫn hiện đúng.
            </p>
          </li>
          <li className="flex items-start gap-2.5">
            <StepNum n={2} />
            <p className="min-w-0 flex-1 text-xs leading-relaxed">
              Mở <ConsoleLink href="https://www.blogger.com/" text="Blogger" /> → chọn blog → <strong>Chủ đề (Theme)</strong> → bấm mũi tên cạnh <strong>Tùy chỉnh</strong> → <strong>Chỉnh sửa HTML</strong> → chọn hết nội dung cũ (Ctrl+A) → dán theme mới → <strong>Lưu</strong>. Giao diện đổi ngay, không mất bài.
            </p>
          </li>
          <li className="flex items-start gap-2.5">
            <StepNum n={3} />
            <p className="min-w-0 flex-1 text-xs leading-relaxed">
              Cập nhật trang giới thiệu (đã có sẵn trên blog): bấm <strong>“Sao chép Trang Giới thiệu”</strong> bên dưới → Blogger → <strong>Trang (Pages)</strong> → sửa trang <strong>Giới thiệu</strong> → chuyển khung soạn sang <strong>chế độ xem HTML</strong> → dán đè nội dung mới → <strong>Cập nhật</strong>. URL trang giữ nguyên <span className="font-mono">/p/the-source-la-gi-source-la-pham-nghien.html</span> (tiêu đề không đổi) — nội dung mới (TB 03/12) đã bỏ phần công cụ biên soạn và cuối trang để email tiếp nhận thắc mắc/góp ý <span className="font-mono">vietnq130593@gmail.com</span>.
            </p>
          </li>
          <li className="flex items-start gap-2.5">
            <StepNum n={4} />
            <p className="min-w-0 flex-1 text-xs leading-relaxed">
              Chuẩn bị kiếm tiền: <strong>Cài đặt</strong> → mục <strong>Adult content (Nội dung người trưởng thành) → TẮT</strong> (bắt buộc để AdSense duyệt — hiện đang bật, cần tắt ngay), rồi đăng ký <ConsoleLink href="https://search.google.com/search-console" text="Google Search Console" /> và gửi <span className="font-mono">sitemap.xml</span> của blog.
            </p>
          </li>
          <li className="flex items-start gap-2.5">
            <StepNum n={5} />
            <p className="min-w-0 flex-1 text-xs leading-relaxed">
              Bật bình luận cho khách: Blogger → <strong>Cài đặt</strong> → mục <strong>Nhận xét</strong> → <strong>Vị trí nhận xét</strong> chọn <span className="font-mono">Nhúng</span> (khung bình luận nằm ngay cuối bài), <strong>Ai có thể bình luận</strong> chọn <span className="font-mono">Bất kỳ ai</span> (khách không cần tài khoản Google). Nút <strong>Theo dõi</strong> nằm sẵn trên thanh điều hướng (mở hộp theo dõi Blogger của blog) và dải CTA cuối mỗi bài — không cần cấu hình thêm.
            </p>
          </li>
        </ol>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-9" asChild>
            <a href="/blogger-theme.xml" download="the-source-blogger-theme.xml">
              <Download className="size-4" aria-hidden /> Tải theme (.xml)
            </a>
          </Button>
          <Button variant="outline" className="h-9" onClick={() => void copyStatic("/blogger-theme.xml", "theme")} disabled={busy === "theme"}>
            {busy === "theme" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Copy className="size-4" aria-hidden />} Sao chép theme
          </Button>
          <Button variant="outline" className="h-9" onClick={() => void copyStatic("/blogger-about.html", "trang Giới thiệu")} disabled={busy === "about"}>
            {busy === "about" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Copy className="size-4" aria-hidden />} Trang Giới thiệu
          </Button>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Bài mới tự gắn nhãn <span className="font-mono">English</span> / <span className="font-mono">Tiếng Việt</span> (2 chế độ xem) và nhãn lĩnh vực theo <strong>cờ tích tại Cổng 2</strong> (Khoa học xã hội · Khoa học sự sống · Khoa học ứng dụng · Khoa học máy tính & AI) — 4 tab đầu trang lọc đúng theo các nhãn này, bài liên ngành xuất hiện ở nhiều tab. Thanh chuyển ngôn ngữ tự nhúng chéo giữa bản EN – VI. Từ v9: cuối mỗi bài có khung bình luận của Blogger (tùy cài đặt Nhận xét ở bước 5) và nút <strong>Theo dõi</strong> mở hộp theo dõi blog. Từ v10 (TB 03/12): <strong>tab lĩnh vực đứng hàng riêng</strong> — trên máy tới tablet thanh điều hướng tự xuống 2 hàng, tab không còn bị nút Theo dõi / chọn ngôn ngữ che mất; khi tab tràn ngang có vệt mờ dần bên phải báo còn tab, ô tìm kiếm chỉ ẩn dưới 480px. Trang Giới thiệu live đã cập nhật qua Blogger API (bỏ phần công cụ biên soạn, cuối trang để email tiếp nhận thắc mắc/góp ý <span className="font-mono">vietnq130593@gmail.com</span>).
        </p>
      </div>
    </SettingsCard>
  )
}

// ── Màn chính ─────────────────────────────────────────────────────────────
export function SettingsScreen() {
  const { toast } = useToast()
  const [data, setData] = useState<SettingsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  // form rubric + style guide
  const [rubricWeights, setRubricWeights] = useState<Record<string, number> | null>(null)
  const [styleMd, setStyleMd] = useState("")
  const [savingRubric, setSavingRubric] = useState(false)
  const [savingStyle, setSavingStyle] = useState(false)

  // công cụ thử truy vấn
  const [searchQ, setSearchQ] = useState("")
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null)

  // nhập khoá API trực tiếp (TB yêu cầu 02/12) — key dán vào đây, ghi vào env sandbox ngay
  const [keyForm, setKeyForm] = useState({ openalex: "", googleApiKey: "" })
  const [savingKey, setSavingKey] = useState<"" | "openalex" | "googleApiKey">("")

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api<SettingsResponse>("/api/settings")
      .then((r) => {
        if (cancelled) return
        setData(r)
        setError(null)
        // FIX rà soát 11/2026: mọi hành động trong thẻ Blogger (lưu client id,
        // đổi blog, tắt dry-run…) đều bump reloadKey → trước đây re-seed vô điều
        // kiện này XÓA MẤT rubric/style guide TB đang sửa dở. Giờ chỉ re-seed
        // khi không có chỉnh sửa chưa lưu (so với bản server trước đó).
        const prevRubric = data?.rubric
        const rubricDirty = !!prevRubric && prevRubric.some((c) => (rubricWeights?.[c.key] ?? 0) !== c.weight)
        if (!rubricDirty) setRubricWeights(Object.fromEntries(r.rubric.map((c) => [c.key, c.weight])))
        const styleDirty = !!data?.styleGuide && styleMd !== data.styleGuide.contentMd
        if (!styleDirty) setStyleMd(r.styleGuide?.contentMd ?? "")
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // data/rubricWeights/styleMd đọc từ closure lúc effect chạy — cố ý: chỉ re-run khi reloadKey đổi
  }, [reloadKey])

  const rubricTotal = useMemo(
    () => Object.values(rubricWeights ?? {}).reduce((a, b) => a + b, 0),
    [rubricWeights],
  )
  const rubricDirty = useMemo(() => {
    if (!rubricWeights || !data) return false
    return data.rubric.some((c) => (rubricWeights[c.key] ?? 0) !== c.weight)
  }, [rubricWeights, data])
  const styleDirty = !!data?.styleGuide && styleMd !== data.styleGuide.contentMd

  async function saveKey(kind: "openalex" | "googleApiKey") {
    const value = keyForm[kind].trim()
    if (!value) return
    setSavingKey(kind)
    try {
      const r = await apiPut<{ results?: string[] }>("/api/settings", { [kind]: value })
      toast({
        title: "Đã lưu khoá",
        description: r.results?.[0] ?? "Khoá ghi vào env sandbox — hiệu lực ngay, không cần khởi động lại.",
      })
      setKeyForm((f) => ({ ...f, [kind]: "" })) // xoá ô nhập sau khi lưu — không giữ key trên màn hình
      setReloadKey((k) => k + 1)
    } catch (e) {
      toast({ title: "Không lưu được khoá", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSavingKey("")
    }
  }

  async function saveRubric() {
    if (!rubricWeights || rubricTotal !== 10) return
    setSavingRubric(true)
    try {
      await apiPut("/api/settings", { rubricWeights })
      toast({ title: "Đã lưu trọng số rubric", description: "Tổng 10 điểm — chuẩn chấm Cổng 2." })
      setReloadKey((k) => k + 1)
    } catch (e) {
      toast({ title: "Không lưu được rubric", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSavingRubric(false)
    }
  }

  async function saveStyle() {
    if (!styleMd.trim()) return
    setSavingStyle(true)
    try {
      await apiPut("/api/settings", { styleGuideMd: styleMd })
      toast({ title: "Đã lưu style guide", description: "Phiên bản mới ghi vào trí nhớ thủ tục (BB 4.10)." })
      setReloadKey((k) => k + 1)
    } catch (e) {
      toast({ title: "Không lưu được style guide", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSavingStyle(false)
    }
  }

  async function runSearch() {
    const q = searchQ.trim()
    if (!q) return
    setSearchLoading(true)
    try {
      const r = await api<SearchResponse>(`/api/search?q=${encodeURIComponent(q)}&k=6`)
      setSearchResults(r)
    } catch (e) {
      toast({ title: "Truy vấn lỗi", description: (e as Error).message, variant: "destructive" })
    } finally {
      setSearchLoading(false)
    }
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <Alert variant="destructive">
          <AlertTitle>Không tải được cài đặt</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex min-h-9 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent transition-colors"
            >
              <RotateCcw className="size-4" aria-hidden /> Thử lại
            </button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  if (loading || !data || !rubricWeights) {
    return (
      <div className="mx-auto w-full max-w-6xl grid xl:grid-cols-2 gap-4 md:gap-4" aria-label="Đang tải cài đặt">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className="p-4 md:p-4 gap-4">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-32 w-full" />
          </Card>
        ))}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl grid xl:grid-cols-2 gap-4 md:gap-4 items-start">
      {/* ── Cột trái: khoá API · model embed · lịch cron ── */}
      <div className="space-y-4 md:space-y-4">
        <SettingsCard icon={KeyRound} title="Khoá API (sandbox secrets)" desc="Tình trạng cấu hình — giá trị thật chỉ nằm trong env sandbox, không hiển thị.">
          <ul className="space-y-2">
            {KEY_ROWS.map((row) => {
              const ok = data.keys[row.key]
              return (
                <li key={row.key} className="flex items-center gap-3 rounded-lg border p-2.5">
                  <span
                    className={
                      ok
                        ? "mt-0.5 size-2.5 shrink-0 rounded-full bg-chart-2"
                        : "mt-0.5 size-2.5 shrink-0 rounded-full bg-muted-foreground/30"
                    }
                    role="img"
                    aria-label={ok ? "Đã cấu hình" : "Chưa cấu hình"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{row.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {row.desc} — <span className="font-mono">{row.env}</span>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={ok ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "text-muted-foreground"}
                  >
                    {ok ? "Sẵn sàng" : "Chưa có"}
                  </Badge>
                </li>
              )
            })}
          </ul>

          {/* Nhập khoá trực tiếp (TB yêu cầu 02/12) — thay vì sửa file .env tay */}
          <div className="mt-3 space-y-2 border-t pt-3" aria-label="Nhập khoá API">
            <div className="text-xs font-medium text-muted-foreground">Nhập khoá mới — dán key rồi bấm Lưu, ghi vào env sandbox và hiệu lực ngay:</div>
            <div className="flex gap-2">
              <Input
                value={keyForm.openalex}
                onChange={(e) => setKeyForm((f) => ({ ...f, openalex: e.target.value }))}
                placeholder="OpenAlex API key (api.openalex.org)"
                aria-label="Dán OpenAlex API key"
                autoComplete="off"
                className="font-mono text-[13px]"
              />
              <Button
                className="h-9 shrink-0"
                onClick={() => saveKey("openalex")}
                disabled={savingKey !== "" || !keyForm.openalex.trim()}
              >
                {savingKey === "openalex" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                Lưu
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                value={keyForm.googleApiKey}
                onChange={(e) => setKeyForm((f) => ({ ...f, googleApiKey: e.target.value }))}
                placeholder="Google API key — đọc lượt xem Blogger (bắt buộc, OAuth không đủ)"
                aria-label="Dán Google API key cho thống kê lượt xem"
                autoComplete="off"
                className="font-mono text-[13px]"
              />
              <Button
                className="h-9 shrink-0"
                onClick={() => saveKey("googleApiKey")}
                disabled={savingKey !== "" || !keyForm.googleApiKey.trim()}
              >
                {savingKey === "googleApiKey" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                Lưu
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Lưu ý: Google/Blogger ở trên là <strong>OAuth2</strong> (đăng bài) — còn endpoint thống kê lượt xem Google chỉ nhận <strong>API key riêng</strong> (tạo ở Google Cloud Console, cùng project OAuth hiện tại). Key ghi vào .env + .env.local (BB 3.11) — không vào DB, không vào repo.
            </p>
          </div>

          <Alert className="mt-3 text-xs">
            <AlertDescription>
              <p>Khoá chỉ nằm trong env sandbox — không vào DB, không vào repo (BB 3.11). OpenAlex BẮT BUỘC từ 02/2026 (không key: 100 credits/ngày chia IP dùng chung — đã cạn) — dán key vào ô phía trên hoặc nạp vào <span className="font-mono">.env OPENALEX_API_KEY</span>. Medium/Google cấp theo pha P4.</p>
            </AlertDescription>
          </Alert>
        </SettingsCard>

        <SettingsCard icon={Boxes} title="Model embed — swap-provider" desc="Một model duy nhất cho toàn kho ở MVP; đổi model đồng nghĩa re-embed toàn kho.">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5">
              <Badge className="bg-primary text-primary-foreground">{data.embed.provider}</Badge>
              <span className="font-mono text-sm">{data.embed.model}</span>
              <span className="text-xs text-muted-foreground">· {fmtNumber(data.embed.dim)} chiều</span>
            </div>
            <ul className="space-y-1.5">
              {data.embed.providers.map((pr) => (
                <li key={pr.key} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{pr.label}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{pr.key}</div>
                  </div>
                  <Badge
                    variant="outline"
                    className={pr.available ? "border-chart-2/40 bg-chart-2/10 text-chart-2" : "text-muted-foreground"}
                  >
                    {pr.available ? "Sẵn sàng" : "Chưa có key"}
                  </Badge>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-muted-foreground">1 model duy nhất cho toàn kho ở MVP (17.1 A1) — đổi model = re-embed toàn kho.</p>

            <div className="space-y-2 border-t pt-3">
              <Label htmlFor="emb-q" className="text-xs text-muted-foreground">Thử truy vấn 2 tầng</Label>
              <div className="flex gap-2">
                <Input
                  id="emb-q"
                  placeholder="Thử: algorithmic fairness hiring…"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") runSearch()
                  }}
                  aria-label="Truy vấn thử trên kho embedding"
                />
                <Button className="h-9 shrink-0" onClick={runSearch} disabled={searchLoading || !searchQ.trim()}>
                  {searchLoading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
                  Tìm
                </Button>
              </div>
              {searchResults && (
                <div className="space-y-1.5 rounded-lg border p-2.5">
                  {searchResults.results.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Không tìm thấy node nào khớp truy vấn.</p>
                  ) : (
                    searchResults.results.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 px-1 py-0.5">
                        <span className="text-[11px] font-mono text-muted-foreground tabular-nums w-4 shrink-0">{i + 1}.</span>
                        <span className="text-xs line-clamp-1 flex-1 min-w-0">{r.label}</span>
                        <Badge variant="outline" className="text-[10px]">{r.kind}</Badge>
                        {r.domain && <DomainBadge domain={r.domain} className="text-[10px]" />}
                        <span className="text-[11px] tabular-nums text-muted-foreground shrink-0">{r.score.toFixed(3)}</span>
                      </div>
                    ))
                  )}
                  <p className="border-t pt-1.5 text-[11px] text-muted-foreground">
                    {searchResults.provider} · {searchResults.model} · {fmtNumber(searchResults.dim)} chiều
                  </p>
                </div>
              )}
            </div>
          </div>
        </SettingsCard>

        <SettingsCard icon={AlarmClock} title="Lịch cron 8 lượt (giờ VN)" desc="Mỗi lượt wake-up chạy pha tương ứng — idempotent, tiếp nối từ điểm dừng.">
          <div className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs text-muted-foreground w-24">Giờ VN</TableHead>
                  <TableHead className="text-xs text-muted-foreground w-32">Pha</TableHead>
                  <TableHead className="text-xs text-muted-foreground">Việc cần làm</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.cron.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Badge variant="outline" className="border-primary/40 text-primary font-mono">{c.timeVN}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-medium">{c.phase}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="text-xs text-muted-foreground">{c.desc}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-[11px] text-muted-foreground">Đã đăng ký qua Z.ai cron — mỗi lượt wake-up chạy pha tương ứng, idempotent, tiếp nối từ điểm dừng (BB mục 11).</p>
          </div>
        </SettingsCard>
      </div>

      {/* ── Cột phải: Blogger P4 live · rubric · style guide · truy vấn ingest ── */}
      <div className="space-y-4 md:space-y-4">
        {data.blogger ? (
          <BloggerCard blogger={data.blogger} onReload={() => setReloadKey((k) => k + 1)} />
        ) : null}

        <BloggerThemeCard />

        <SettingsCard icon={Scale} title="Rubric Ban biên tập" desc="8 tiêu chí chấm mù — tổng trọng số phải bằng 10.">
          <div className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs text-muted-foreground">Tiêu chí</TableHead>
                  <TableHead className="text-xs text-muted-foreground w-24 text-right">Trọng số</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rubric.map((c) => (
                  <TableRow key={c.key}>
                    <TableCell className="whitespace-normal">
                      <div className="text-sm font-medium">{c.title}</div>
                      <div className="text-xs text-muted-foreground">{c.desc}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={1}
                        max={5}
                        value={rubricWeights[c.key] ?? 1}
                        onChange={(e) => {
                          const n = parseInt(e.target.value, 10)
                          const v = Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 1
                          setRubricWeights((w) => ({ ...(w ?? {}), [c.key]: v }))
                        }}
                        className="w-16 h-9 text-center tabular-nums"
                        disabled={savingRubric}
                        aria-label={`Trọng số tiêu chí ${c.title}`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium">Tổng:</span>
                <span className="text-lg font-bold tabular-nums">{rubricTotal}</span>
                {rubricTotal === 10 ? (
                  <Badge variant="outline" className="border-chart-2/40 bg-chart-2/10 text-chart-2">Đúng chuẩn 10 điểm</Badge>
                ) : (
                  <Badge variant="outline" className="border-destructive/30 bg-destructive/10 text-destructive">Tổng phải bằng 10</Badge>
                )}
              </div>
              <Button className="h-9" onClick={saveRubric} disabled={rubricTotal !== 10 || !rubricDirty || savingRubric}>
                {savingRubric && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Lưu trọng số
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">≥8/10 mới lên Cổng 2 (BB 26.1 — siết từ ≥7); hiệu chỉnh theo phán quyết TB là 1 trong 7 hình thức học (BB 6).</p>
          </div>
        </SettingsCard>

        <SettingsCard icon={BookMarked} title="Style guide" desc="Bộ chuẩn giọng/định dạng — trí nhớ thủ tục của toàn viện.">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="style-md" className="text-xs text-muted-foreground">Nội dung style guide (markdown)</Label>
              <span className="text-[11px] text-muted-foreground">
                Phiên bản {data.styleGuide ? data.styleGuide.version : "—"}
                {data.styleGuide ? ` · cập nhật ${relTime(data.styleGuide.updatedAt)}` : ""}
              </span>
            </div>
            <Textarea
              id="style-md"
              className="min-h-[220px] font-mono text-sm thin-scroll"
              value={styleMd}
              onChange={(e) => setStyleMd(e.target.value)}
              disabled={savingStyle}
              aria-label="Nội dung style guide"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-muted-foreground">Mỗi lần lưu tạo version mới (procedural memory — BB 4.10).</p>
              <Button className="h-9 shrink-0" onClick={saveStyle} disabled={!styleDirty || savingStyle}>
                {savingStyle && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Lưu phiên bản mới
              </Button>
            </div>
          </div>
        </SettingsCard>

        <SettingsCard icon={Database} title="Truy vấn ingest (kho tri thức)" desc="INGEST 05:30 mỗi ngày — chuỗi fallback OpenAlex → Crossref → arXiv (BB 19).">
          <div className="space-y-3">
            <div className="max-h-96 overflow-y-auto thin-scroll rounded-lg border">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="text-xs text-muted-foreground">Khối</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Truy vấn</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Nguồn</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Bật</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Chạy cuối</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.ingestQueries.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell><DomainBadge domain={q.domain} className="text-[10px]" /></TableCell>
                      <TableCell className="max-w-[220px] whitespace-normal">
                        <span className="font-mono text-[11px]">{q.query}</span>
                      </TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px] uppercase">{q.source}</Badge></TableCell>
                      <TableCell>
                        <Switch
                          checked={q.enabled}
                          disabled
                          aria-label={`Truy vấn khối ${q.domain} — ${q.enabled ? "đang bật" : "đang tắt"} (chỉ đọc)`}
                        />
                      </TableCell>
                      <TableCell>
                        <span className="text-[11px] text-muted-foreground">{relTime(q.lastRunAt)}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border p-2.5 text-xs">
              <span><span className="font-semibold">Nguồn</span> {fmtNumber(data.stats.sources)}</span>
              <span><span className="font-semibold">Node</span> {fmtNumber(data.stats.nodes)}</span>
              <span><span className="font-semibold">Cạnh</span> {fmtNumber(data.stats.edges)}</span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 rounded-full bg-chart-2" aria-hidden />
                Máy dò rút hồi hoạt động — các nguồn bị rút hồi tự động cấm trích dẫn
              </span>
            </div>
          </div>
        </SettingsCard>
      </div>
    </div>
  )
}
