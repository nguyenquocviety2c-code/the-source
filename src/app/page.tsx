"use client"
// THE SOURCE — App shell (BB 9.2–9.3): điều hướng bên trái · 6 màn · UI tiếng Việt · nền sáng academic
import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { useAppStore, type TabId } from "@/lib/store"
import { useToast } from "@/hooks/use-toast"
import { apiPost } from "@/lib/api-client"
import { LoginOverlay } from "@/components/app/login-overlay"
import { DashboardScreen } from "@/components/screens/dashboard-screen"
import { QueueScreen } from "@/components/screens/queue-screen"
import { LibraryScreen } from "@/components/screens/library-screen"
import { ProjectsScreen } from "@/components/screens/projects-screen"
import { ScheduleScreen } from "@/components/screens/schedule-screen"
import { SettingsScreen } from "@/components/screens/settings-screen"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  LayoutDashboard,
  ClipboardCheck,
  Library,
  FolderKanban,
  CalendarClock,
  Settings,
  LogOut,
  Moon,
  Sun,
  FlaskConical,
} from "lucide-react"
import { cn } from "@/lib/utils"

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; star?: boolean }[] = [
  { id: "dashboard", label: "Bảng điều khiển", icon: LayoutDashboard },
  { id: "queue", label: "Hàng chờ duyệt", icon: ClipboardCheck, star: true },
  { id: "library", label: "Thư viện", icon: Library, star: true },
  { id: "projects", label: "Dự án", icon: FolderKanban },
  { id: "schedule", label: "Lịch đăng", icon: CalendarClock },
  { id: "settings", label: "Cài đặt", icon: Settings },
]

export default function Home() {
  const { tab, setTab, overview, refreshOverview } = useAppStore()
  const { theme, setTheme } = useTheme()
  const { toast } = useToast()
  const [authed, setAuthed] = useState<boolean | null>(null)
  // hydration-safe: false trên server, true trên client — không cần setState trong effect
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )

  const onUnauthorized = useCallback(() => setAuthed(false), [])
  useEffect(() => {
    window.addEventListener("ts-unauthorized", onUnauthorized)
    return () => window.removeEventListener("ts-unauthorized", onUnauthorized)
  }, [onUnauthorized])

  useEffect(() => {
    // kiểm session: ok = đã đăng nhập; 401 → sự kiện ts-unauthorized hiện màn đăng nhập
    void refreshOverview().then((ok) => {
      if (ok) setAuthed(true)
    })
  }, [refreshOverview])

  // bắt query param kết quả OAuth Blogger (BB 23.4): /?blogger=ok&email=… | /?blogger=error&reason=…
  // Toaster nằm ở layout nên toast hiện được kể cả khi content chưa mount (chưa đăng nhập)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const ok = q.get("blogger") === "ok"
    const err = q.get("blogger") === "error" ? (q.get("reason") || "lỗi không rõ") : null
    if (!ok && !err) return
    const email = q.get("email")
    window.history.replaceState({}, "", window.location.pathname)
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

  async function logout() {
    await apiPost("/api/auth/logout", {})
    setAuthed(false)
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
  if (!authed) return <LoginOverlay onOk={() => { setAuthed(true); refreshOverview() }} />

  const queueCount = (overview?.gates.gate1 ?? 0) + (overview?.gates.gate2 ?? 0)
  const todayVN = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" })

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex flex-1 min-h-0">
        {/* ── Sidebar (desktop) ── */}
        <aside className="hidden md:flex w-64 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
          <div className="flex items-center gap-3 px-5 pt-6 pb-4">
            <img src="/logo.png" alt="Logo The Source" className="size-10 rounded-lg" />
            <div>
              <div className="font-bold tracking-tight leading-tight">The Source</div>
              <div className="text-[11px] text-muted-foreground">Research, Verified</div>
            </div>
          </div>
          <nav className="flex-1 px-3 py-2 space-y-1" aria-label="Điều hướng chính">
            {TABS.map((t) => {
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active ? "bg-primary text-primary-foreground shadow-sm" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  )}
                >
                  <t.icon className="size-4.5 shrink-0" />
                  <span className="flex-1 text-left">{t.label}</span>
                  {t.star && active && <span aria-hidden>⭐</span>}
                  {t.id === "queue" && queueCount > 0 && (
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums", active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-chart-4/15 text-chart-4")}>
                      {queueCount}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
          <div className="border-t px-4 py-4 space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs">TB</div>
              <div className="leading-tight">
                <div className="font-medium text-sm">Tổng biên tập</div>
                <div className="text-[11px] text-muted-foreground">Duyệt 3 cổng · ~15–20 phút/bài</div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                {theme === "dark" ? "Sáng" : "Tối"}
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-destructive hover:text-destructive" onClick={logout}>
                <LogOut className="size-4" />
                Thoát
              </Button>
            </div>
          </div>
        </aside>

        {/* ── Main ── */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* header di động + desktop */}
          <header className="border-b bg-paper/80 backdrop-blur px-4 md:px-8 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-base md:text-lg font-bold tracking-tight truncate">
                  {TABS.find((t) => t.id === tab)?.label}
                  {tab === "queue" && <span aria-hidden className="ml-1">⭐</span>}
                </h1>
                <p className="text-xs text-muted-foreground capitalize hidden sm:block">{todayVN}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {overview?.dryRun && (
                  <Badge variant="outline" className="border-chart-3/50 bg-chart-3/15 text-chart-4 text-[11px]" title="Chấp nhận 13.7: dry-run mặc định — đăng thật khi TB cấp token & bật PUBLISH_DRY_RUN=0">
                    Dry-run ON
                  </Badge>
                )}
                {queueCount > 0 && (
                  <Badge variant="outline" className="border-chart-4/40 bg-chart-4/10 text-chart-4 text-[11px]">
                    {queueCount} chờ duyệt
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="md:hidden size-9"
                  aria-label="Đổi giao diện sáng/tối"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                >
                  {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
              </div>
            </div>
          </header>

          {/* thanh điều hướng di động */}
          <nav className="md:hidden border-b bg-sidebar overflow-x-auto" aria-label="Điều hướng di động">
            <div className="flex min-w-max px-2 py-2 gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap",
                    tab === t.id ? "bg-primary text-primary-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent",
                  )}
                >
                  <t.icon className="size-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
          </nav>

          <main className="flex-1 px-4 md:px-8 py-5 md:py-7 min-w-0">
            {tab === "dashboard" && <DashboardScreen />}
            {tab === "queue" && <QueueScreen />}
            {tab === "library" && <LibraryScreen />}
            {tab === "projects" && <ProjectsScreen />}
            {tab === "schedule" && <ScheduleScreen />}
            {tab === "settings" && <SettingsScreen />}
          </main>

          <footer className="mt-auto border-t bg-paper/70 px-4 md:px-8 py-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
              <div>
                <span className="font-semibold text-foreground/70">The Source</span> — Viện nghiên cứu một người + lực lượng agent · Niche ML × Xã hội
              </div>
              <div>AI 80% · TB 20% · Trích dẫn kiểm DOI · Disclosure AI mỗi bài</div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}
