"use client"
// MÀN: Đội agent (BB 25.3) — TB muốn thấy danh sách các team agent + luồng công việc
// thực tế của chúng. Toàn bộ nội dung lấy từ code pipeline THẬT (src/lib/agents + phases):
//  - 10 agent live: Ingest · Scout · Researcher · Writer · Enricher (BB 29 · nút
//    Nghiên cứu bổ sung tại Cổng 2) · Translator · Translation-Reviewer · Fact-checker · Hội đồng chấm
//    mù · Publisher · Consolidator
//  - TB (con người) giữ 3 cổng duyệt — AI 80% · TB 20%
//  - Hoạt động gần đây: agent_runs thật từ /api/overview (store chung).
// K4 (04/12): thẻ Đo lường & hiệu năng — /api/metrics (đếm LLM từ lúc boot +
// thời gian theo loại bước 7 ngày + kho đánh giá retrieval + hội đồng 30 ngày).
import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Activity,
  Bot,
  Compass,
  Database,
  FlaskConical,
  Languages,
  Microscope,
  MoonStar,
  PenLine,
  Send,
  ShieldCheck,
  UserRound,
  Users,
  ImageIcon,
  CheckCircle2,
  CircleDashed,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import { api } from "@/lib/api-client"
import type { MetricsResponse } from "@/lib/types"
import { relTime } from "@/components/app/format"

// ── Danh sách agent THẬT trong hệ thống (đối chiếu src/lib/agents/*) ──────────
type AgentSpec = {
  icon: LucideIcon
  name: string
  team: string
  phase: string
  cron?: string
  desc: string
}

const AGENTS: AgentSpec[] = [
  {
    icon: Database,
    name: "Ingest",
    team: "Thu thập",
    phase: "INGEST",
    cron: "05:30",
    desc: "Nạp nguồn mới từ Crossref, OpenAlex, arXiv, Eupmc, HuggingFace theo 8 truy vấn ingestion; kiểm DOI + gắn trust score.",
  },
  {
    icon: Compass,
    name: "Scout",
    team: "Thu thập",
    phase: "SCOUT",
    cron: "06:00",
    desc: "Đào đề tài từ kho nguồn + trend; đề xuất charter (6 trường) vào Cổng 1 chờ TB duyệt.",
  },
  {
    icon: FlaskConical,
    name: "Researcher",
    team: "Sản xuất",
    phase: "RESEARCH",
    desc: "Lên dàn ý (outline) + truy xuất bằng chứng RAG từ vector store theo charter đã duyệt.",
  },
  {
    icon: PenLine,
    name: "Writer",
    team: "Sản xuất",
    phase: "DRAFT",
    desc: "Viết bản EN theo style guide; khung 1.600–2.200 từ (quick) / 2.400–3.200 (deep) — chuẩn Medium ~7 phút đọc; gắn claim [n] cho từng trích dẫn.",
  },
  {
    icon: Microscope,
    name: "Enricher",
    team: "Sản xuất",
    phase: "ENRICH (thủ công)",
    desc: "Nghiên cứu bổ sung theo lệnh TB tại Cổng 2: kiểm tra số từ đúng thiết lập · chiều sâu · tính hấp dẫn · nội dung thiếu · ảnh minh hoạ → thu nguồn mới → tự viết lại bài → sinh ảnh → hội đồng chấm lại (BB 29).",
  },
  {
    icon: ShieldCheck,
    name: "Fact-checker",
    team: "Kiểm định",
    phase: "CITATION-CHECK",
    desc: "Cơ KHÍ không LLM: DOI sống? (Handle) · rút hồi? (Crossref) · claim ↔ nguồn khớp? (cosine embed).",
  },
  {
    icon: Users,
    name: "Hội đồng chấm mù",
    team: "Kiểm định",
    phase: "REVIEW",
    desc: "3 reviewer context cách ly (người chấm ≠ người viết), chấm rubric 8 tiêu chí /10 (độ sâu phân tích, văn phong, ...); TB chỉ thấy điểm trung bình tại Cổng 2.",
  },
  {
    icon: Languages,
    name: "Translator",
    team: "Xuất bản",
    phase: "PUBLISH",
    desc: "Dịch bản VN cho Blogger (canonical trỏ Medium) — chạy trong pha PUBLISH sau khi TB duyệt Cổng 2. 29/11: VI-REVIEWER đã bỏ theo chỉ thị TB — bản dịch không soát tự động, TB trực tiếp biên tập qua vi-edit.",
  },
  {
    icon: Send,
    name: "Publisher",
    team: "Xuất bản",
    phase: "PUBLISH",
    desc: "Đăng thật lên Blogger qua API v3 (đã kết nối Google) + lên kế hoạch Medium kèm canonical URL.",
  },
  {
    icon: MoonStar,
    name: "Consolidator",
    team: "Bộ nhớ",
    phase: "CONSOLIDATE",
    cron: "23:00",
    desc: "Tổng hợp đêm: rà nguồn cũ >6 tháng bị rút hồi, phát hiện cộng đồng Leiden, promote kinh nghiệm/theme.",
  },
]

// Luồng công việc chuẩn — AI 80% · TB 20% (3 cổng duyệt của con người)
const WORKFLOW: { time: string; icon: LucideIcon; title: string; detail: string; human?: boolean }[] = [
  {
    time: "05:30",
    icon: Database,
    title: "Ingest nguồn mới",
    detail: "Nạp paper mới theo 8 truy vấn · kiểm DOI sống · trust score · cờ rút hồi",
  },
  {
    time: "06:00",
    icon: Compass,
    title: "Scout đề xuất charter",
    detail: "Đào đề tài từ kho + trend → xếp hàng Cổng 1",
  },
  {
    time: "",
    icon: UserRound,
    title: "Cổng 1 — TB duyệt charter",
    detail: "Con người quyết định: đề tài nào được thành dự án",
    human: true,
  },
  {
    time: "06:30*",
    icon: FlaskConical,
    title: "Research → Draft",
    detail: "Dàn ý + RAG bằng chứng → viết bản EN kèm claim [n]",
  },
  {
    time: "",
    icon: ShieldCheck,
    title: "Fact-check cơ khí",
    detail: "DOI sống · rút hồi · claim ↔ nguồn (cosine) — không qua LLM",
  },
  {
    time: "",
    icon: Users,
    title: "Hội đồng chấm mù",
    detail: "3 reviewer cách ly chấm rubric 8 tiêu chí /10 — đủ ngưỡng ≥8.0 mới lên Cổng 2",
  },
  {
    time: "",
    icon: UserRound,
    title: "Cổng 2 — TB duyệt bài cuối",
    detail: "Con người đọc TOÀN BÀI + đối chiếu claim→DOI rồi phán quyết — có thể bấm Nghiên cứu bổ sung để agent kiểm tra & tự hoàn thiện bài trước",
    human: true,
  },
  {
    time: "",
    icon: Send,
    title: "Publish",
    detail: "Dịch VN → đăng Blogger (live) + kế hoạch Medium (canonical)",
  },
  {
    time: "23:00",
    icon: MoonStar,
    title: "Consolidate đêm",
    detail: "Rà rút hồi + bộ nhớ kinh nghiệm + phân tích cộng đồng đồ thị",
  },
]

const TEAM_TONE: Record<string, string> = {
  "Thu thập": "border-chart-2/40 bg-chart-2/10 text-chart-2",
  "Sản xuất": "border-primary/30 bg-primary/10 text-primary",
  "Kiểm định": "border-chart-4/40 bg-chart-4/10 text-chart-4",
  "Xuất bản": "border-chart-2/40 bg-chart-2/10 text-chart-2",
  "Bộ nhớ": "border-border bg-muted text-muted-foreground",
}

const ROLE_LABEL: Record<string, string> = {
  consolidator: "Consolidator",
  scout: "Scout",
  researcher: "Researcher",
  writer: "Writer",
  enricher: "Enricher",
  translator: "Translator",
  vi_reviewer: "Translation-Reviewer",
  fact_checker: "Fact-checker",
  r1: "Hội đồng chấm mù",
  r2: "Hội đồng chấm mù",
  r3: "Hội đồng chấm mù",
  publisher: "Publisher",
  ingest: "Ingest",
  evaluator: "Evaluator (golden)",
}

export function AgentsScreen() {
  const { overview } = useAppStore()
  const activity = overview?.activity ?? []
  const llm = overview?.llm
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    api<MetricsResponse>("/api/metrics")
      .then((m) => {
        if (!cancelled) setMetrics(m)
      })
      .catch(() => {
        /* màn này không bắt buộc — giữ nguyên trạng thái hiện có */
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4 md:space-y-4">
      <p className="text-xs text-muted-foreground">
        AI 80% · TB 20% — 10 agent thật chạy pipeline, 3 cổng duyệt thuộc con người. Số liệu dưới đây là trạng thái
        thật của hệ thống, không có dữ liệu demo.
      </p>

      {/* ── Luồng công việc chuẩn ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="size-4 text-primary" aria-hidden />
            Luồng công việc (cron giờ VN)
          </CardTitle>
          <CardDescription>
            *Research chạy sau Cổng 1 ở lượt cron 06:30 hoặc ngay khi TB duyệt — pipeline tự nối các pha.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-0">
            {WORKFLOW.map((w, i) => (
              <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                {/* trục nối bước */}
                {i < WORKFLOW.length - 1 && (
                  <span aria-hidden className="absolute left-[15px] top-9 bottom-0 w-px bg-border" />
                )}
                <span
                  className={cn(
                    "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border",
                    w.human ? "border-primary/50 bg-primary/10 text-primary" : "border-border bg-card text-foreground/70",
                  )}
                >
                  <w.icon className={cn("size-4", w.human && "text-primary")} aria-hidden />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <p className="text-sm font-semibold leading-snug">{w.title}</p>
                    <CronBadge time={w.time} />
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{w.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* ── Danh sách agent ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bot className="size-4 text-primary" aria-hidden />
            Danh sách team agent ({AGENTS.length})
          </CardTitle>
          <CardDescription>Mỗi agent một vai trò xác định trong pipeline — cùng nhau phục vụ 3 cổng duyệt của TB.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {AGENTS.map((a) => (
              <div key={a.name} className="flex min-w-0 flex-col gap-2 rounded-lg border bg-paper p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <a.icon className="size-4" aria-hidden />
                    </span>
                    <p className="truncate text-sm font-semibold">{a.name}</p>
                  </div>
                  <Badge variant="outline" className={cn("shrink-0 px-1.5 text-[10px]", TEAM_TONE[a.team])}>
                    {a.team}
                  </Badge>
                </div>
                <p className="min-w-0 text-xs leading-relaxed text-muted-foreground">{a.desc}</p>
                <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground/80">
                  <span className="font-mono uppercase">{a.phase}</span>
                  {a.cron && (
                    <>
                      <span aria-hidden>·</span>
                      <span>cron {a.cron} VN</span>
                    </>
                  )}
                  <span aria-hidden>·</span>
                  <span className="text-chart-2">đang hoạt động</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── K4 (04/12) — Đo lường & hiệu năng (số thật từ /api/metrics) ── */}
      <MetricsCard metrics={metrics} />

      {/* ── Trả lời câu hỏi TB: agent ảnh — CHƯA CÓ ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ImageIcon className="size-4 text-chart-4" aria-hidden />
            Ảnh minh hoạ cho bài đăng — hiện CHƯA có agent
          </CardTitle>
          <CardDescription>
            Trạng thái thật: chưa có agent nào lo việc xác định số lượng ảnh lẫn thiết kế ảnh cho bài đăng.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-chart-4/40 bg-chart-4/10 text-chart-4">
              <CircleDashed className="size-3" aria-hidden />
              Chưa triển khai — thuộc roadmap
            </Badge>
            <Badge variant="outline" className="bg-paper text-muted-foreground">
              Bảng MediaAsset đã sẵn
            </Badge>
            <Badge variant="outline" className="bg-paper text-muted-foreground">
              Kho ảnh R2 CDN đã quy hoạch
            </Badge>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Thiếu: (1) agent <span className="font-medium text-foreground/80">Image Planner</span> — quyết định mỗi bài cần
            bao nhiêu ảnh, đặt ở mục nào theo style guide; (2) agent{" "}
            <span className="font-medium text-foreground/80">Image Designer</span> — sinh ảnh bằng AI (z-ai image
            generation) hoặc chọn ảnh nguồn mở có license, upload lên R2, gắn MediaAsset vào bài trước khi PUBLISH. Cả
            hai có thể thêm vào pha PUBLISH khi TB đồng ý triển khai.
          </p>
        </CardContent>
      </Card>

      {/* ── Ngân sách LLM + hoạt động gần đây ── */}
      <div className="grid gap-4 md:gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ngân sách LLM (thật)</CardTitle>
            <CardDescription>Chống vòng lặp agent — mỗi dự án có trần riêng, hệ thống có trần chung.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {llm ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">Tổng hệ thống</span>
                    <span className="tabular-nums text-muted-foreground">
                      {llm.used}/{llm.budget} lệnh gọi
                    </span>
                  </div>
                  <Progress value={llm.budget > 0 ? Math.min(100, (llm.used / llm.budget) * 100) : 0} className="h-2" />
                </div>
                {llm.projects.length > 0 && (
                  <ul className="space-y-2">
                    {llm.projects.map((p) => (
                      <li key={p.code} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono">{p.code}</span>
                          <span className="tabular-nums text-muted-foreground">
                            {p.used}/{p.budget}
                          </span>
                        </div>
                        <Progress value={p.budget > 0 ? Math.min(100, (p.used / p.budget) * 100) : 0} className="h-1.5" />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <Skeleton className="h-16 w-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Hoạt động agent gần đây</CardTitle>
            <CardDescription>Sổ agent_runs thật — mới nhất trên cùng.</CardDescription>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có hoạt động nào được ghi.</p>
            ) : (
              <ul className="thin-scroll max-h-96 space-y-2 overflow-y-auto pr-1">
                {activity.map((r) => (
                  <li key={r.id} className="rounded-lg border bg-paper p-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Badge variant="outline" className="px-1.5 text-[10px]">
                        {ROLE_LABEL[r.agentRole] ?? r.agentRole}
                      </Badge>
                      <span className="text-xs font-medium">{r.action}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{relTime(r.createdAt)}</span>
                    </div>
                    {r.resultSummary && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {r.resultSummary}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// K4 (04/12) — thẻ đo lường & hiệu năng: tổng hợp quan sát vận hành thật:
// LLM từ lúc boot server · thời gian theo loại bước pipeline 7 ngày (median) ·
// kho đánh giá retrieval (golden/shadow) · hội đồng chấm mù 30 ngày.
function fmtMs(ms: number): string {
  return ms >= 60_000 ? `${Math.round(ms / 60_000)} phút` : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`
}

function MetricsCard({ metrics }: { metrics: MetricsResponse | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4 text-primary" aria-hidden />
          Đo lường & hiệu năng (thật)
        </CardTitle>
        <CardDescription>
          Đếm từ lúc khởi động server (PM2 restart thì đặt lại) · thời gian theo loại bước pipeline lấy 7 ngày gần nhất · đánh giá retrieval theo kho RetrievalEval.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!metrics ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* LLM từ lúc boot */}
            <div className="rounded-lg border bg-paper p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lệnh gọi LLM</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{metrics.llmProcess.calls}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                từ lúc {relTime(new Date(metrics.llmProcess.bootAt).toISOString())}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {metrics.llmProcess.calls > 0 ? (
                  <>
                    OK {metrics.llmProcess.ok} · lỗi {metrics.llmProcess.failed}
                    {metrics.llmProcess.avgMs != null && <> · TQ {fmtMs(metrics.llmProcess.avgMs)}</>}
                    {metrics.llmProcess.maxMs > 0 && <> · chậm nhất {fmtMs(metrics.llmProcess.maxMs)}</>}
                  </>
                ) : (
                  "chưa có lượt gọi nào từ lúc khởi động"
                )}
              </p>
            </div>
            {/* Bước pipeline 7 ngày */}
            <div className="rounded-lg border bg-paper p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bước pipeline · 7 ngày</p>
              {metrics.steps.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">chưa có bước nào hoàn tất trong 7 ngày</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {metrics.steps.slice(0, 5).map((s) => (
                    <li key={s.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground" title={s.name}>
                        {s.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {s.n}× · TQ <span className="font-medium text-foreground/80">{fmtMs(s.medianMs)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {/* Đánh giá retrieval */}
            <div className="rounded-lg border bg-paper p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Đánh giá retrieval</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="bg-paper text-[11px] tabular-nums">golden {metrics.evals.golden}</Badge>
                <Badge variant="outline" className="bg-paper text-[11px] tabular-nums">shadow {metrics.evals.shadow}</Badge>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {metrics.evals.lastGoldenAt
                  ? `lượt golden gần nhất ${relTime(metrics.evals.lastGoldenAt)} · ${metrics.evals.lastGoldenRunId ?? ""}`
                  : "chưa có lượt golden nào"}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                golden tự chạy hàng tuần trong pha CONSOLIDATE; shadow đã tắt theo mặc định (K1) — bật RETRIEVAL_SHADOW=1 khi cần A/B.
              </p>
            </div>
            {/* Hội đồng 30 ngày */}
            <div className="rounded-lg border bg-paper p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hội đồng chấm mù · 30 ngày</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {metrics.reviews.avgTotal != null ? `${metrics.reviews.avgTotal.toFixed(2)}/10` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {metrics.reviews.n30d} lượt chấm / {metrics.reviews.articles} bài
                {metrics.reviews.passRate != null && <> · {(metrics.reviews.passRate * 100).toFixed(0)}% lượt đạt</>}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// Badge giờ cron cho bước luồng — bước không có cron thì trả null
function CronBadge({ time }: { time: string }) {
  return time ? (
    <Badge variant="outline" className="bg-paper px-1.5 text-[10px] tabular-nums text-muted-foreground">
      {time}
    </Badge>
  ) : null
}
