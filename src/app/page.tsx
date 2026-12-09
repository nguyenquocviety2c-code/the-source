"use client"
// THE SOURCE — App shell (BB 9.2–9.3): điều hướng bên trái · UI tiếng Việt · nền sáng academic
// AUDIT 08/12 (C-01): cổng đăng nhập đơn nhân sự — GET /api/auth/session lúc mở app;
// mọi 401 từ api-client phát sự kiện "ts-unauthorized" → quay lại màn đăng nhập.
import { useEffect, useState, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { useAppStore, type TabId } from "@/lib/store"
import { useToast } from "@/hooks/use-toast"
import { DashboardScreen } from "@/components/screens/dashboard-screen"
import { QueueScreen } from "@/components/screens/queue-screen"
import { LibraryScreen } from "@/components/screens/library-screen"
import { ProjectsScreen } from "@/components/screens/projects-screen"
import { IdeasScreen } from "@/components/screens/ideas-screen"
import { ScheduleScreen } from "@/components/screens/schedule-screen"
import { SettingsScreen } from "@/components/screens/settings-screen"
import { AgentsScreen } from "@/components/screens/agents-screen"
import { EnrichBackgroundMonitor } from "@/components/app/enrich-monitor"
import { LoginGate } from "@/components/app/login-gate"
import { Button } from "@/components/ui/button"
import {
  LayoutDashboard,
  ClipboardCheck,
  Library,
  FolderKanban,
  Lightbulb,
  CalendarClock,
  Settings,
  Moon,
  Sun,
  FlaskConical,
  Mail,
  TriangleAlert,
  Bot,
} from "lucide-react"
import { cn } from "@/lib/utils"

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; star?: boolean }[] = [
  { id: "dashboard", label: "Bảng điều khiển", icon: LayoutDashboard },
  { id: "queue", label: "Hàng chờ duyệt", icon: ClipboardCheck, star: true },
  { id: "library", label: "Thư viện", icon: Library, star: true },
  { id: "projects", label: "Dự án", icon: FolderKanban },
  { id: "ideas", label: "Ý tưởng", icon: Lightbulb, star: true },
  { id: "schedule", label: "Lịch đăng", icon: CalendarClock },
  { id: "agents", label: "Đội agent", icon: Bot },
  { id: "settings", label: "Cài đặt", icon: Settings },
]

export default function Home() {
  const { tab, setTab, overview, refreshOverview } = useAppStore()
  const { theme, setTheme } = useTheme()
  const { toast } = useToast()
  // hydration-safe: false trên server, true trên client — không cần setState trong effect
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  // AUDIT 08/12 (C-01): null = đang kiểm phiên · true = đã đăng nhập · false = cần login
  const [authed, setAuthed] = useState<boolean | null>(null)

  useEffect(() => {
    let alive = true
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => {
        if (alive) setAuthed(r.ok)
      })
      .catch(() => {
        if (alive) setAuthed(false)
      })
    const onUnauthorized = () => setAuthed(false)
    window.addEventListener("ts-unauthorized", onUnauthorized)
    return () => {
      alive = false
      window.removeEventListener("ts-unauthorized", onUnauthorized)
    }
  }, [])

  useEffect(() => {
    if (authed) void refreshOverview()
  }, [authed, refreshOverview])

  // bắt query param kết quả OAuth Blogger (BB 23.4): /?blogger=ok&email=… | /?blogger=error&reason=…
  // Toaster nằm ở layout nên toast hiện được kể cả khi content chưa mount (chưa đăng nhập)
  // BB 24.5: Google cấm nhúng iframe nên consent chạy trong tab riêng — tab đó có
  // window.opener (iframe preview): báo preview nạp lại rồi tự đóng; đóng không được
  // thì vẫn hiện toast ngay tại tab để TB biết kết quả.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const ok = q.get("blogger") === "ok"
    const err = q.get("blogger") === "error" ? (q.get("reason") || "lỗi không rõ") : null
    if (!ok && !err) return
    const email = q.get("email")
    window.history.replaceState({}, "", window.location.pathname)
    const opener = window.opener
    if (opener && opener !== window) {
      try {
        opener.location.reload() // iframe preview nạp lại — thấy trạng thái Đã kết nối mới
      } catch {
        // opener đã đóng / khác origin — bỏ qua, tự hiển thị tại tab này
      }
      if (ok) {
        window.close()
        if (window.closed) return // đóng sạch — không render thêm gì
      }
    }
    if (ok) {
      setTab("settings") // tới thẳng wizard chọn blog — TB khỏi tự tìm màn Cài đặt
      toast({
        title: "Đã kết nối Google Blogger",
        description: email ? `Tài khoản: ${email}` : "Tiếp tục: chọn blog trong Cài đặt.",
      })
    } else {
      toast({ title: "Kết nối Blogger thất bại", description: err, variant: "destructive" })
    }
    // toast/setTab ổn định theo module — chỉ chạy 1 lần lúc mount để bắt query OAuth
  }, [])

  useEffect(() => {
    if (!authed) return
    const t = setInterval(() => refreshOverview(), 60_000) // poll nhẹ 60s
    return () => clearInterval(t)
  }, [authed, refreshOverview])

  if (authed === false) {
    return <LoginGate onSuccess={() => setAuthed(true)} />
  }

  if (!mounted || authed === null) {
    // Shell hiển thị ngay cả khi SSR/chưa hydrate — không bao giờ màn hình trắng
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background">
        <FlaskConical className="size-8 animate-pulse text-primary" aria-label="Đang tải" />
        <p className="text-sm text-muted-foreground">Đang khởi động The Source…</p>
      </div>
    )
  }

  const queueCount = (overview?.gates?.gate1 ?? 0) + (overview?.gates?.gate2 ?? 0)
  const todayVN = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" })

  // ── Pill tài khoản Google (BB 25.1) — TB muốn thấy ngay góc phải "đang kết nối
  // bằng tài khoản nào" (thay 2 ô Dry-run ON / N chờ duyệt cũ). Bấm pill → Cài đặt.
  const g = overview?.google
  const gEmail = g?.accountEmail ?? null
  const gConnected = !!g?.connected
  const gLiveOk = gConnected && (g?.liveOk ?? false)
  const gNoAccess = gLiveOk && g?.blogAccess === "no-access"
  const gOkState = gLiveOk && !gNoAccess
  const gTitle = !gConnected
    ? "Chưa kết nối Google — bấm để mở wizard Blogger trong Cài đặt."
    : !gLiveOk
      ? "Token đã hết hiệu lực — bấm để Kết nối lại trong Cài đặt."
      : gNoAccess
        ? `Token hợp lệ nhưng tài khoản ${gEmail ?? "này"} KHÔNG có quyền với blog thesource-x — bấm để xem hướng dẫn trong Cài đặt.`
        : gEmail
          ? `Google đã kết nối: ${gEmail} — token hoạt động, có quyền blog đích. Bấm để mở Cài đặt.`
          : "Google ĐÃ kết nối và token hoạt động, nhưng lần consent trước thiếu quyền đọc email — bấm vào đây, sau đó bấm \"Kết nối Google\" trong Cài đặt và đồng ý thêm quyền email để góc phải hiện địa chỉ Gmail (BB 25.2)."

  return (
    // Bố cục app-scroll (TB yêu cầu 11/2026): sidebar + header + footer cố định,
    // chỉ <main> cuộn — lăn chuột sidebar không di chuyển, footer luôn sát đáy viewport
    <div className="h-dvh flex overflow-hidden bg-background aurora-bg">
      {/* ── Sidebar (desktop) — kính mờ, cố định trọn chiều cao ── */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border/70 bg-sidebar/70 backdrop-blur-xl text-sidebar-foreground">
        <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
          <img src="/logo.png" alt="Logo The Source" className="size-8 rounded-lg" />
          <div>
            <div className="font-bold tracking-tight leading-tight text-sm">The Source</div>
            <div className="text-[10px] text-muted-foreground">Research, Verified</div>
          </div>
        </div>
        <nav className="flex-1 px-2.5 py-1.5 space-y-1 overflow-y-auto thin-scroll" aria-label="Điều hướng chính">
          {TABS.map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "w-full flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-all",
                    active
                      ? "bg-linear-to-b from-[color-mix(in_oklab,var(--primary)_80%,white)] to-primary text-primary-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/0.4),0_2px_0_0_var(--primary-deep),0_6px_14px_-6px_color-mix(in_oklab,var(--primary)_50%,transparent)]"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  )}
                >
                  <t.icon className="size-4 shrink-0" />
                  <span className="flex-1 text-left">{t.label}</span>
                  {t.star && active && <span aria-hidden>⭐</span>}
                  {t.id === "queue" && queueCount > 0 && (
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums", active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-chart-4/15 text-chart-4")}>
                      {queueCount}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
          <div className="border-t px-3 pt-3 pb-4 space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <div className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-[11px]">TB</div>
              <div className="leading-tight">
                <div className="font-medium text-xs">Tổng biên tập</div>
                <div className="text-[10px] text-muted-foreground">Duyệt 3 cổng · ~15–20 phút/bài</div>
              </div>
            </div>
            <Button variant="outline" size="sm" className="h-8 w-full text-xs" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
              {theme === "dark" ? "Sáng" : "Tối"}
            </Button>
          </div>
        </aside>

        {/* ── Main ── */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* header di động + desktop — kính mờ, cố định */}
          <header className="glass border-b px-4 md:px-6 py-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-base md:text-lg font-bold tracking-tight truncate">
                  {TABS.find((t) => t.id === tab)?.label}
                </h1>
                <p className="text-[11px] text-muted-foreground capitalize hidden sm:block">{todayVN}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {/* Pill tài khoản Google đang kết nối (BB 25.1) — bấm mở Cài đặt */}
                {g && (
                  <button
                    type="button"
                    onClick={() => setTab("settings")}
                    title={gTitle}
                    aria-label={`Trạng thái Google Blogger: ${gTitle}`}
                    className={cn(
                      "flex h-8 max-w-[52vw] sm:max-w-[240px] items-center gap-2 rounded-full border px-2.5 text-xs font-medium transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      !gConnected
                        ? "border-border bg-muted/40 text-muted-foreground"
                        : gLiveOk && !gNoAccess
                          ? "border-chart-2/40 bg-chart-2/10 text-chart-2"
                          : "border-chart-4/40 bg-chart-4/10 text-chart-4",
                    )}
                  >
                    {!gConnected ? (
                      <Mail className="size-3.5 shrink-0" aria-hidden />
                    ) : gOkState && gEmail ? (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-chart-2/15 text-[10px] font-bold uppercase" aria-hidden>
                        {gEmail.charAt(0)}
                      </span>
                    ) : (
                      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                    )}
                    <span className="truncate">
                      {!gConnected
                        ? "Chưa kết nối Google"
                        : !gLiveOk
                          ? "Google — token hết hạn"
                          : gOkState
                            ? (gEmail ?? "Đã kết nối — cấp lại email")
                            : (gEmail ?? "Google — chưa có quyền blog")}
                    </span>
                  </button>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="md:hidden size-8"
                  aria-label="Đổi giao diện sáng/tối"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                >
                  {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
              </div>
            </div>
          </header>

          {/* thanh điều hướng di động — kính mờ, cố định */}
          <nav className="md:hidden glass border-b overflow-x-auto" aria-label="Điều hướng di động">
            <div className="flex min-w-max px-2 py-1.5 gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium whitespace-nowrap transition-all",
                    tab === t.id
                      ? "bg-linear-to-b from-[color-mix(in_oklab,var(--primary)_80%,white)] to-primary text-primary-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/0.35),0_2px_0_0_var(--primary-deep)]"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent",
                  )}
                >
                  <t.icon className="size-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
          </nav>

          <main className="flex-1 overflow-y-auto thin-scroll px-4 md:px-6 py-4 min-w-0">
            {tab === "dashboard" && <DashboardScreen />}
            {tab === "queue" && <QueueScreen />}
            {tab === "library" && <LibraryScreen />}
            {tab === "projects" && <ProjectsScreen />}
            {tab === "ideas" && <IdeasScreen />}
            {tab === "schedule" && <ScheduleScreen />}
            {tab === "agents" && <AgentsScreen />}
            {tab === "settings" && <SettingsScreen />}
          </main>

          {/* footer luôn sát đáy viewport — main cuộn bên trên */}
          <footer className="glass border-t px-4 md:px-6 py-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[10px] text-muted-foreground">
              <div className="min-w-0 shrink">
                <span className="font-semibold text-foreground/70">The Source</span> — Viện nghiên cứu một người + lực lượng
                agent · Niche ML × Xã hội
              </div>
              <div className="shrink-0 sm:text-right">AI 80% · TB 20% · Trích dẫn kiểm DOI · Chất lượng hơn tốc độ</div>
            </div>
          </footer>
          {/* BB 33 — pill tiến độ “Nghiên cứu bổ sung” chạy nền: nổi góc phải,
              sống qua mọi tab, F5 tự bám lại; bấm Xem → quay về tab Hàng chờ */}
          <EnrichBackgroundMonitor onOpenQueue={() => setTab("queue")} />
        </div>
    </div>
  )
}
