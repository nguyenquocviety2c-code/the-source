"use client"
// MÀN: Dự án (BB 9.2) — đang chạy + chờ cổng + lưu trữ; charter, mốc tiến độ, log hậu kiểm, vòng đời
import { useEffect, useState } from "react"
import {
  Archive,
  Bot,
  Check,
  CheckCircle2,
  Circle,
  ClipboardList,
  Compass,
  ExternalLink,
  FileText,
  FolderOpen,
  History,
  Inbox,
  Languages,
  MoonStar,
  Newspaper,
  PenLine,
  RotateCcw,
  Scale,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react"
import { api } from "@/lib/api-client"
import { useAppStore } from "@/lib/store"
import { DomainBadge, LangBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { fmtDateVN, relTime } from "@/components/app/format"
import type { ProjectCard, ProjectsResponse } from "@/lib/types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

// ── Icon theo vai trò agent (BB 7) ───────────────────────────────────────
type RoleMeta = { icon: React.ComponentType<{ className?: string }>; label: string }
const ROLE_ICONS: Record<string, RoleMeta> = {
  scout: { icon: Compass, label: "Scout" },
  researcher: { icon: Search, label: "Researcher" },
  writer: { icon: PenLine, label: "Writer" },
  r1: { icon: Scale, label: "R1" },
  r2: { icon: Scale, label: "R2" },
  r3: { icon: Scale, label: "R3" },
  translator: { icon: Languages, label: "Translator" },
  publisher: { icon: Send, label: "Publisher" },
  consolidator: { icon: MoonStar, label: "Consolidator" },
  lead: { icon: Compass, label: "Lead" },
  fact_checker: { icon: ShieldCheck, label: "Fact-checker" },
}

type SectionId = "pending" | "active" | "archived"

function CountChip({ n }: { n: number }) {
  return (
    <span className="rounded-full bg-muted px-1.5 py-px text-[11px] font-bold tabular-nums text-muted-foreground">
      {n}
    </span>
  )
}

// ── Thẻ dự án trong danh sách ─────────────────────────────────────────────
function ProjectTile({ p, onOpen }: { p: ProjectCard; onOpen: () => void }) {
  const pct = p.llmBudget > 0 ? Math.round((p.llmUsed / p.llmBudget) * 100) : 0
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`Mở dự án ${p.code}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen()
        }
      }}
      className="cursor-pointer p-4 md:p-5 gap-2.5 text-left hover:border-primary/40 hover:shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <Badge className="bg-primary text-primary-foreground font-mono text-[11px]">{p.code}</Badge>
        <span className="text-[11px] text-muted-foreground shrink-0">{relTime(p.createdAt)}</span>
      </div>
      <h3 className="font-semibold leading-snug line-clamp-2">{p.title ?? p.code}</h3>
      <div className="flex flex-wrap gap-1.5">
        <DomainBadge domain={p.domain} />
        <TierBadge tier={p.productType} />
        <StatusBadge status={p.status} />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
          LLM {p.llmUsed}/{p.llmBudget}
        </span>
        <Progress value={pct} className="h-1.5 flex-1" aria-label={`Ngân sách LLM đã dùng ${pct}%`} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">{p.articles.length} bài:</span>
        {p.articles.length === 0 ? (
          <span className="text-xs text-muted-foreground/70">chưa có</span>
        ) : (
          p.articles.map((a) => <StatusBadge key={a.id} status={a.status} className="px-1.5 text-[10px]" />)
        )}
      </div>
    </Card>
  )
}

function EmptySection({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <Card className="p-10 gap-2 items-center text-center">
      <Icon className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-sm text-muted-foreground">{label}</p>
    </Card>
  )
}

// ── Hộp thoại dự án: charter + bài + hậu kiểm + agent runs ────────────────
function ProjectDialog({ project, onClose, onOpenLibrary }: { project: ProjectCard | null; onClose: () => void; onOpenLibrary: () => void }) {
  if (!project) return null
  const p = project
  const doneCount = p.milestones.filter((m) => m.done).length
  const llmPct = p.llmBudget > 0 ? Math.round((p.llmUsed / p.llmBudget) * 100) : 0

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl w-[95vw] h-[90vh] gap-0 p-0 flex flex-col overflow-hidden">
        <DialogHeader className="p-4 md:p-6 pb-3 border-b space-y-2 text-left shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="bg-primary text-primary-foreground font-mono text-[11px]">{p.code}</Badge>
            <StatusBadge status={p.status} />
            <DomainBadge domain={p.domain} />
            <TierBadge tier={p.productType} />
          </div>
          <DialogTitle className="text-left font-semibold leading-snug">{p.title ?? p.code}</DialogTitle>
          <DialogDescription className="text-left text-xs">
            Tạo {fmtDateVN(p.createdAt)}
            {p.approvedAt ? ` · duyệt ${fmtDateVN(p.approvedAt)}` : ""}
            {p.archivedAt ? ` · lưu trữ ${fmtDateVN(p.archivedAt)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 min-h-0">
          <ScrollArea className="h-full thin-scroll">
            <div className="px-4 md:px-6 py-4 md:py-5 space-y-5">
              {/* ── Charter ── */}
              <section className="space-y-3" aria-label="Charter dự án">
                <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                  <FileText className="size-4 text-primary" aria-hidden /> Charter
                </h3>

                {p.researchQuestions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">Câu hỏi nghiên cứu</div>
                    <ul className="space-y-1">
                      {p.researchQuestions.map((rq, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <Badge variant="outline" className="text-[10px] mt-0.5 shrink-0">{rq.type}</Badge>
                          <span className="leading-snug">{rq.q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-chart-2">
                      <Check className="size-3.5" aria-hidden /> Trong phạm vi
                    </div>
                    <p className="text-sm leading-snug">{p.scopeIn}</p>
                  </div>
                  <div className="rounded-lg border p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                      <X className="size-3.5" aria-hidden /> Ngoài phạm vi
                    </div>
                    <p className="text-sm leading-snug">{p.scopeOut}</p>
                  </div>
                </div>

                {p.keywords.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">Từ khoá</div>
                    <div className="flex flex-wrap gap-1.5">
                      {p.keywords.map((k) => (
                        <Badge key={k} variant="outline" className="text-[11px]">{k}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {p.seedSources.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">Nguồn hạt giống</div>
                    <ul className="space-y-1.5">
                      {p.seedSources.map((s, i) => (
                        <li key={i} className="rounded-lg border p-2.5 space-y-0.5">
                          <div className="text-sm font-medium leading-snug">{s.title}</div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                            {s.doi && (
                              <a
                                href={`https://doi.org/${s.doi}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-primary hover:underline inline-flex items-center gap-1"
                              >
                                {s.doi} <ExternalLink className="size-3" aria-hidden />
                              </a>
                            )}
                            <span>{s.why}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {p.milestones.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1.5">
                        <ClipboardList className="size-3.5" aria-hidden /> Mốc tiến độ
                      </div>
                      <span className="text-[11px] text-muted-foreground tabular-nums">{doneCount}/{p.milestones.length}</span>
                    </div>
                    <ul className="space-y-1">
                      {p.milestones.map((m, i) => (
                        <li key={i} className="flex items-center gap-2 text-sm">
                          {m.done ? (
                            <CheckCircle2 className="size-4 shrink-0 text-chart-2" aria-label="Đã xong" />
                          ) : (
                            <Circle className="size-4 shrink-0 text-muted-foreground/50" aria-label="Chưa xong" />
                          )}
                          <span className={m.done ? "" : "text-muted-foreground"}>{m.name}</span>
                          <Badge variant="outline" className="text-[10px] ml-auto">{m.target}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground shrink-0 tabular-nums">Ngân sách LLM {p.llmUsed}/{p.llmBudget}</span>
                  <Progress value={llmPct} className="h-1.5 flex-1" aria-label={`Ngân sách LLM đã dùng ${llmPct}%`} />
                </div>

                {p.charterNote && (
                  <blockquote className="rounded-lg bg-accent/50 border p-3 text-sm italic text-muted-foreground">
                    “{p.charterNote}”
                  </blockquote>
                )}
              </section>

              {/* ── Quyết định Cổng 1 ── */}
              {p.gate && (
                <section className="rounded-lg border p-3 space-y-1.5" aria-label="Quyết định Cổng 1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold">Cổng 1 — Tổng biên tập</span>
                    <StatusBadge status={p.gate.decision} />
                  </div>
                  {p.gate.note && <p className="text-sm text-muted-foreground">{p.gate.note}</p>}
                  {p.gate.decidedAt && (
                    <p className="text-[11px] text-muted-foreground">Quyết định {fmtDateVN(p.gate.decidedAt)}</p>
                  )}
                </section>
              )}

              {/* ── Bài của dự án ── */}
              {p.articles.length > 0 && (
                <section className="space-y-2" aria-label="Bài của dự án">
                  <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                    <Newspaper className="size-4 text-primary" aria-hidden /> Bài của dự án ({p.articles.length})
                  </h3>
                  <ul className="space-y-1.5">
                    {p.articles.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={onOpenLibrary}
                          className="w-full min-h-11 flex items-center gap-2 rounded-lg border p-2.5 text-left hover:bg-accent transition-colors"
                          aria-label={`Mở thư viện — ${a.title}`}
                        >
                          <span className="flex-1 min-w-0 text-sm line-clamp-1">{a.title}</span>
                          <StatusBadge status={a.status} className="text-[10px]" />
                          <TierBadge tier={a.tier} className="text-[10px]" />
                          <LangBadge lang={a.lang} className="text-[10px]" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-muted-foreground">Bấm vào bài để mở màn Thư viện.</p>
                </section>
              )}

              {/* ── Hậu kiểm sau khi đăng ── */}
              {p.postmortem && (
                <section aria-label="Hậu kiểm sau khi đăng">
                  <Card className="bg-accent/50 p-4 gap-2">
                    <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                      <ScrollText className="size-4 text-primary" aria-hidden /> Hậu kiểm sau khi đăng
                    </h3>
                    <p className="text-sm italic leading-relaxed text-foreground/80">{p.postmortem}</p>
                  </Card>
                </section>
              )}

              {/* ── Agent runs timeline ── */}
              {p.agentRuns.length > 0 && (
                <section className="space-y-2" aria-label="Lịch sử chạy agent">
                  <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                    <History className="size-4 text-primary" aria-hidden /> Lịch sử chạy agent ({p.agentRuns.length})
                  </h3>
                  <ScrollArea className="max-h-72 rounded-lg border p-3 thin-scroll">
                    <div className="space-y-3">
                      {p.agentRuns.map((run) => {
                        const meta = ROLE_ICONS[run.agentRole]
                        const RoleIcon = meta?.icon ?? Bot
                        return (
                          <div key={run.id} className="flex gap-2.5">
                            <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
                              <RoleIcon className="size-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-medium">{meta?.label ?? run.agentRole}</span>
                                <span className="text-xs text-muted-foreground font-mono">{run.action}</span>
                                <span className="text-[11px] text-muted-foreground ml-auto shrink-0">{relTime(run.createdAt)}</span>
                              </div>
                              <p className="text-xs text-muted-foreground line-clamp-2">{run.resultSummary ?? "—"}</p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </ScrollArea>
                </section>
              )}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Màn chính ─────────────────────────────────────────────────────────────
export function ProjectsScreen() {
  const setAppTab = useAppStore((s) => s.setTab)
  const [data, setData] = useState<ProjectsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState<SectionId>("pending")
  const [dialogProject, setDialogProject] = useState<ProjectCard | null>(null)

  useEffect(() => {
    let cancelled = false
    // setters qua microtask — tránh setState đồng bộ trong effect (cascading render)
    Promise.resolve()
      .then(() => {
        if (!cancelled) setLoading(true)
      })
      .then(() => api<ProjectsResponse>("/api/projects"))
      .then((r) => {
        if (!cancelled) {
          setData(r)
          setError(null)
        }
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
  }, [reloadKey])

  const lists: Record<SectionId, ProjectCard[] | undefined> = {
    pending: data?.pending,
    active: data?.active,
    archived: data?.archived,
  }

  function renderSection(id: SectionId, emptyLabel: string, EmptyIcon: React.ComponentType<{ className?: string }>) {
    const list = lists[id] ?? []
    if (list.length === 0) return <EmptySection icon={EmptyIcon} label={emptyLabel} />
    return (
      <div className="grid md:grid-cols-2 gap-4">
        {list.map((p) => (
          <ProjectTile key={p.id} p={p} onOpen={() => setDialogProject(p)} />
        ))}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-6">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Không tải được danh sách dự án</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent transition-colors"
            >
              <RotateCcw className="size-4" aria-hidden /> Thử lại
            </button>
          </AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="grid md:grid-cols-2 gap-4" aria-label="Đang tải dự án">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="p-5 gap-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-1.5 w-full" />
              <Skeleton className="h-6 w-1/2" />
            </Card>
          ))}
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as SectionId)}>
          <TabsList className="w-full h-auto flex-wrap justify-start md:w-fit">
            <TabsTrigger value="pending" className="h-11 sm:h-9 gap-2 px-3">
              Chờ Cổng 1 <CountChip n={data?.pending.length ?? 0} />
            </TabsTrigger>
            <TabsTrigger value="active" className="h-11 sm:h-9 gap-2 px-3">
              Đang chạy <CountChip n={data?.active.length ?? 0} />
            </TabsTrigger>
            <TabsTrigger value="archived" className="h-11 sm:h-9 gap-2 px-3">
              Đã lưu trữ <CountChip n={data?.archived.length ?? 0} />
            </TabsTrigger>
          </TabsList>
          <TabsContent value="pending" className="mt-4 space-y-3">
            {renderSection("pending", "Không có dự án chờ Cổng 1", Inbox)}
          </TabsContent>
          <TabsContent value="active" className="mt-4 space-y-3">
            {renderSection("active", "Không có dự án đang chạy", FolderOpen)}
          </TabsContent>
          <TabsContent value="archived" className="mt-4 space-y-3">
            {renderSection("archived", "Không có dự án lưu trữ", Archive)}
          </TabsContent>
        </Tabs>
      )}

      <ProjectDialog
        project={dialogProject}
        onClose={() => setDialogProject(null)}
        onOpenLibrary={() => {
          setDialogProject(null)
          setAppTab("library")
        }}
      />
    </div>
  )
}
