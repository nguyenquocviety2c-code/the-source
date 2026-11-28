"use client"
// MÀN: Hàng chờ duyệt ⭐ (BB 9.2 · tidied BB 25.3) — 3 cổng của Tổng biên tập:
// Cổng 1 charter đề tài (thẻ charter 6 trường + nút Cài đặt đề tài UI-28) ·
// Cổng 2 bài viết (tóm tắt hội đồng chấm mù + đối chiếu claim→DOI + ĐỌC TOÀN
// BÀI trước phán quyết — TB không cần thấy R1/R2/R3 chi tiết) · Cổng 3 sách
// (Phase 2). Hàng nút phán quyết: [Đọc toàn bài · Cài đặt · NGHIÊN CỨU BỔ SUNG
// (BB 29 · UI-ENRICH — agent kiểm tra số từ/chiều sâu/hấp dẫn/thiếu sót/ảnh rồi
// tự sửa bài, chạy nền qua dialog)] + Duyệt / Yêu cầu sửa / Từ chối — CÙNG MỘT
// HÀNG (UI-28). Mọi phán quyết ghi vào sổ cổng.
import { useCallback, useEffect, useRef, useState } from "react"
import { api, apiPost } from "@/lib/api-client"
import { useAppStore } from "@/lib/store"
import { useEnrichMonitor } from "@/lib/enrich-monitor"
import { useToast } from "@/hooks/use-toast"
import { DomainBadge, LangBadge, ScoreBadge, StatusBadge, TierBadge } from "@/components/app/badges"
import { CATEGORY_LABELS, type CategoryKey } from "@/lib/labels"
import { Reader } from "@/components/app/reader"
import { ArticleSettingsDialog } from "@/components/app/article-settings-dialog"
import { CharterSettingsDialog } from "@/components/app/charter-settings-dialog"
import { CharterProjectDialog, type CharterBookAssignment } from "@/components/app/charter-project-dialog"
import { EnrichDialog } from "@/components/app/enrich-dialog"
import { Pager, usePager } from "@/components/app/pager"
import { fmtNumber, relTime } from "@/components/app/format"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCheck,
  ExternalLink,
  Info,
  Languages,
  LoaderCircle,
  Microscope,
  Settings2,
  BookMarked,
  ShieldCheck,
  SquarePen,
  Newspaper,
  TriangleAlert,
  X,
  BadgeCheck,
  RotateCw,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { ArticleCard, ArticleSettings, CharterCard, ClaimCard, GatesResponse } from "@/lib/types"

// ─────────────────────────────────────────────────────────────────────────────
// Kiểu + hằng số
// ─────────────────────────────────────────────────────────────────────────────

type Decision = "approve" | "reject" | "request_changes"
type DecisionTarget = { gate: 1 | 2; entityId: string; label: string }
type GateDecisionResult = { ok: boolean; decisionId: string; effects: string[] }

// Ngưỡng đăng (rubric BB 14.2): trung bình hội đồng ≥ 8.0 mới lên Cổng 2
const GATE2_THRESHOLD = 8.0

const QTYPE_TONE: Record<string, string> = {
  "mô tả": "border-muted-foreground/30",
  "nhân quả": "border-muted-foreground/30",
  "dự báo": "border-muted-foreground/30",
}

// UI-27 · BB 27 — bản dịch VI cho dialog đọc song ngữ: cache theo articleId để
// tắt/bật lại không gọi LLM lần nữa (bản dịch cũng được backend cache vào contentVi)
// 23/11 — TRANSLATION-REVIEWER: bản VI TB đọc luôn là bản ĐÃ ĐƯỢC SOÁT (dịch xong
// backend tự chạy soát: chính tả, thuật ngữ, ngữ pháp, nghĩa) — kèm báo cáo + nút soát lại.
type ViReviewInfo = {
  at: string
  model: string
  pairs: number
  fixesApplied: { find: string; replace: string; reason: string; note: string }[]
  fixesSkipped: { find: string; reason: string }[]
  issues: string[]
  titleFixed: boolean
  changed: boolean
}
type ViEntry = {
  status: "loading" | "done" | "error"
  title?: string
  contentMd?: string
  error?: string
  review?: ViReviewInfo | null
  reviewError?: string | null
  phase?: "translating" | "reviewing"
  // 24/11 — bản VI do TB tự biên tập (đã lưu qua vi-edit): bản CHÍNH — không soi lại
  tbEdited?: boolean
}
type TranslateResponse = {
  ok: boolean
  cached: boolean
  status?: "done" | "started" | "in_progress" | "error"
  phase?: "translating" | "reviewing"
  title?: string
  contentMd?: string
  error?: string
  review?: ViReviewInfo | null
  reviewError?: string | null
  tbEdited?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// MÀN CHÍNH
// ─────────────────────────────────────────────────────────────────────────────

export function QueueScreen() {
  const { overview, refreshOverview } = useAppStore()
  const { toast } = useToast()
  const [gates, setGates] = useState<GatesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("gate1")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<Decision | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Dialog "Yêu cầu sửa" (ghi chú bắt buộc) + AlertDialog "Từ chối" (ghi chú tuỳ chọn)
  const [changesTarget, setChangesTarget] = useState<DecisionTarget | null>(null)
  const [changesNote, setChangesNote] = useState("")
  const [changesError, setChangesError] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<DecisionTarget | null>(null)
  const [rejectNote, setRejectNote] = useState("")
  // BB 25.3 — đọc TOÀN BÀI trước phán quyết Cổng 2 (duyệt cuối trước khi đăng)
  const [readingArticle, setReadingArticle] = useState<ArticleCard | null>(null)
  // UI-27 · BB 27 — dialog Cài đặt bài (spec riêng từng bài: khung số từ, câu hỏi, ý, ghi chú)
  const [settingsArticle, setSettingsArticle] = useState<ArticleCard | null>(null)
  // UI-28 · BB 27 — dialog Cài đặt đề tài (spec riêng từng đề tài tại Cổng 1)
  const [settingsCharter, setSettingsCharter] = useState<CharterCard | null>(null)
  // 29/11 — dialog DỰ ÁN SÁCH (nút Dự án tại Cổng 1): gán đề tài vào cuốn sách
  // (+ chương tuỳ chọn) — bài duyệt Cổng 2 sẽ tự động vào chương cần thiết
  const [projectCharter, setProjectCharter] = useState<CharterCard | null>(null)
  // BB 29 · UI-ENRICH — dialog Nghiên cứu bổ sung (agent ENRICHER chạy nền:
  // kiểm tra số từ/chiều sâu/hấp dẫn/thiếu sót/ảnh → tự viết lại + sinh ảnh + chấm lại)
  const [enrichArticle, setEnrichArticle] = useState<ArticleCard | null>(null)
  // UI-27 · BB 27 — song ngữ EN|VI trong dialog đọc toàn bài: bản VI do LLM dịch
  // (30–120s) để TB đọc duyệt; bản EN là bản gốc sẽ đăng.
  const [bilingual, setBilingual] = useState(false)
  const [viEntries, setViEntries] = useState<Record<string, ViEntry>>({})
  // Chống gọi trùng 1 bài (bật/tắt nhanh): đánh dấu articleId đang dịch
  const viInFlight = useRef<Set<string>>(new Set())

  // 24/11 — TB TỰ BIÊN TẬP BẢN DỊCH VI (dialog Song ngữ · Đọc toàn bài):
  // bật chế độ sửa → gõ lại tiêu đề + nội dung bản VI → LƯU qua /vi-edit.
  // Bản đã lưu = BẢN CHÍNH: bấm Duyệt ở Cổng 2, pha đăng dùng đúng bản TB
  // đã sửa (contentVi) — không dịch lại, không soi tự động.
  const [viEditing, setViEditing] = useState(false)
  const [viEditTitle, setViEditTitle] = useState("")
  const [viEditBody, setViEditBody] = useState("")
  const [viEditDirty, setViEditDirty] = useState(false) // có thay đổi chưa Lưu
  const [viEditSaving, setViEditSaving] = useState(false)
  const [viEditError, setViEditError] = useState<string | null>(null)
  // AlertDialog xác nhận khi cố đóng dialog/bỏ chế độ sửa còn thay đổi chưa lưu —
  // ngữ cảnh quyết định hành động sau khi bỏ: quay lại chế độ đọc hay đóng cả dialog
  const [viEditDiscardWarn, setViEditDiscardWarn] = useState(false)
  const [viEditDiscardAction, setViEditDiscardAction] = useState<"cancel-edit" | "close-dialog">("cancel-edit")

  // Phân trang 10 mục/trang (chỉ thị TB 28/11/2026) — đổi tab cổng thì về trang 1.
  // Badge đếm (tab + CountBadge) vẫn dùng tổng số nguyên vẹn, chỉ danh sách được slice.
  const g1Pager = usePager(gates?.gate1.length ?? 0, activeTab)
  const g2Pager = usePager(gates?.gate2.length ?? 0, activeTab)

  // FIX rà soát 11/2026: chống race out-of-order — đổi tab + phán quyết gần nhau
  // có thể ra 2 GET /api/gates chồng nhau, phản hồi cũ về sau đè dữ liệu mới.
  // Seq counter: chỉ phản hồi MỚI NHẤT được áp vào state.
  const loadSeq = useRef(0)
  const loadGates = useCallback(async () => {
    const seq = ++loadSeq.current
    setLoading(true)
    try {
      const data = await api<GatesResponse>("/api/gates")
      if (seq !== loadSeq.current) return // phản hồi cũ hơn — bỏ
      setGates(data)
      setError(null)
    } catch (e) {
      if (seq !== loadSeq.current) return
      setError((e as Error).message)
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [])

  // Fetch khi mount + sau mỗi lần đổi tab cổng (giữ data cũ, không nhấp nháy skeleton)
  useEffect(() => {
    void loadGates()
  }, [loadGates, activeTab])

  // BB 33 — pill tiến độ enrich chạy nền bấm "Xem" → mở lại dialog đúng bài.
  // Chờ gates có dữ liệu (bài phải nằm trong danh sách Cổng 2) rồi mới mở.
  const enrichOpenRequest = useEnrichMonitor((s) => s.openRequest)
  const enrichClearOpenRequest = useEnrichMonitor((s) => s.clearOpenRequest)
  useEffect(() => {
    if (!enrichOpenRequest || !gates) return
    // enrich chỉ chạy cho bài chờ duyệt tại Cổng 2 (pending_gate2)
    const card = gates.gate2.find((a) => a.articleId === enrichOpenRequest.articleId)
    if (!card) return
    setEnrichArticle(card)
    enrichClearOpenRequest()
  }, [enrichOpenRequest, gates, enrichClearOpenRequest])

  // Gọi LLM dịch bài sang VI — MÔ HÌNH POLL 17/11 (fix 502): API bắt đầu job nền
  // rồi trả NGAY (started/in_progress); job xong ghi cache DB → vòng poll kế trả
  // bài dịch. Mỗi request chỉ sống <1s nên gateway không bao giờ cắt (hồi đó
  // request mở 60–74s bị cắt → "Lỗi HTTP 502 — phản hồi không hợp lệ").
  // 23/11: job giờ là chuỗi DỊCH → SOÁT (TRANSLATION-REVIEWER) — poll chờ tới khi
  // soát xong mới trả bài (trừ khi soát lỗi: trả bản chưa soát + cảnh báo).
  const loadVi = useCallback(async (articleId: string): Promise<void> => {
    if (viInFlight.current.has(articleId)) return
    viInFlight.current.add(articleId)
    setViEntries((prev) => ({ ...prev, [articleId]: { status: "loading" } }))
    try {
      // KHÔNG GIỚI HẠN THỜI GIAN (chỉ thị TB 25/11 — vụ bài dài "Retrieval Units"
      // 64k ký tự: dịch + soát chạy hết ~16 phút phía server, vượt mốc 240s cũ →
      // TB thấy lỗi "chưa xong sau 240 giây" dù job vẫn chạy tới khi xong trọn vẹn).
      // Vòng poll đi theo job tới khi XONG hoặc LỖI: job chết giữa chừng (server
      // restart) → POST /translate tự mở lại job → vòng poll tự lành; server chết
      // hẳn → fetch ném lỗi mạng → vòng thoát. LỖI QUOTA là vĩnh viễn — server trả
      // status "error" kèm thông điệp → vòng dừng NGAY (llm.ts không retry quota).
      for (;;) {
        const res = await apiPost<TranslateResponse>(`/api/articles/${articleId}/translate`, {})
        if (res.contentMd && res.title) {
          setViEntries((prev) => ({
            ...prev,
            [articleId]: {
              status: "done",
              title: res.title!,
              contentMd: res.contentMd!,
              review: res.review ?? null,
              reviewError: res.reviewError ?? null,
              tbEdited: res.tbEdited ?? false,
            },
          }))
          return
        }
        if (res.status === "in_progress" && res.phase) {
          setViEntries((prev) => ({ ...prev, [articleId]: { status: "loading", phase: res.phase } }))
        }
        if (res.status === "error" && res.error) throw new Error(res.error)
        await new Promise((r) => setTimeout(r, 5000))
      }
    } catch (e) {
      setViEntries((prev) => ({ ...prev, [articleId]: { status: "error", error: (e as Error).message } }))
    } finally {
      viInFlight.current.delete(articleId)
    }
  }, [])

  // 23/11 — nút "Soát lại bản dịch": TRANSLATION-REVIEWER chạy lại trên bản VI
  // hiện có (force), sau đó tải lại bản đã soát + báo cáo mới vào cache local.
  const reReviewVi = useCallback(async (articleId: string): Promise<void> => {
    if (viInFlight.current.has(articleId)) return
    viInFlight.current.add(articleId)
    setViEntries((prev) => ({ ...prev, [articleId]: { status: "loading", phase: "reviewing" } }))
    try {
      // KHÔNG GIỚI HẠN THỜI GIAN — cùng lý do loadVi (bài dài soát từng cặp mục
      // EN↔VI có thể quá 240s; kèm retry 429 còn lâu hơn). Vòng poll đi theo job
      // tới khi soát XONG/LỖI; lỗi quota là vĩnh viễn → server trả error → dừng ngay.
      for (;;) {
        const res = await apiPost<TranslateResponse>(`/api/articles/${articleId}/vi-review`, {})
        if (res.status === "error" && res.error) throw new Error(res.error)
        if (res.status === "done") break
        await new Promise((r) => setTimeout(r, 5000))
      }
      // tải lại bản đã soát (cache phía backend đã cập nhật)
      const t = await apiPost<TranslateResponse>(`/api/articles/${articleId}/translate`, {})
      if (t.contentMd && t.title) {
        setViEntries((prev) => ({
          ...prev,
          [articleId]: {
            status: "done",
            title: t.title!,
            contentMd: t.contentMd!,
            review: t.review ?? null,
            reviewError: t.reviewError ?? null,
          },
        }))
      } else {
        throw new Error("Không tải lại được bản dịch sau khi soát")
      }
    } catch (e) {
      setViEntries((prev) => ({ ...prev, [articleId]: { status: "error", error: (e as Error).message } }))
    } finally {
      viInFlight.current.delete(articleId)
    }
  }, [])

  // Bật song ngữ (hoặc mở bài khác khi đang bật) → dịch bài đó nếu chưa có trong cache
  useEffect(() => {
    if (!bilingual || !readingArticle) return
    if (viEntries[readingArticle.articleId]) return // đã có (đang dịch / xong / lỗi) — không gọi lại
    void loadVi(readingArticle.articleId)
  }, [bilingual, readingArticle, viEntries, loadVi])

  // 24/11 — đổi bài đang đọc / đóng dialog → reset chế độ sửa bản VI (không
  // giữ editor dở của bài trước đè lên bài kế tiếp; mất thay đổi chưa lưu thì
  // đã có AlertDialog chặn trước khi đóng).
  useEffect(() => {
    setViEditing(false)
    setViEditDirty(false)
    setViEditError(null)
    setViEditDiscardWarn(false)
  }, [readingArticle?.articleId])

  // Bỏ thay đổi bản VI sau khi TB xác nhận (AlertDialog) — theo ngữ cảnh gọi
  function discardViEdit(action: "cancel-edit" | "close-dialog") {
    setViEditDirty(false)
    setViEditing(false)
    setViEditDiscardWarn(false)
    if (action === "close-dialog") setReadingArticle(null)
  }

  // Bản dịch VI của bài đang đọc (undefined = chưa gọi — hiện placeholder đang dịch)
  // — khai báo trước các handler dùng nó (startViEdit/saveViEdit)
  const readingVi = readingArticle ? viEntries[readingArticle.articleId] : undefined

  // Bật chế độ sửa bản VI — prefill từ bản hiện có (bản đã soát hoặc bản TB đã lưu)
  function startViEdit() {
    if (!readingVi || readingVi.status !== "done") return
    setViEditTitle(readingVi.title ?? "")
    setViEditBody(readingVi.contentMd ?? "")
    setViEditDirty(false)
    setViEditError(null)
    setViEditing(true)
  }

  // LƯU bản VI TB đã sửa — xuống contentVi (bản CHÍNH). Sau khi lưu:
  // · cache local cập nhật đúng bản mới (badge "TB biên tập", không còn báo cáo cũ)
  // · pha đăng (bấm Duyệt Cổng 2) dùng đúng bản này — không dịch lại, không soi lại
  async function saveViEdit() {
    if (!readingArticle) return
    setViEditSaving(true)
    setViEditError(null)
    try {
      const res = await apiPost<{ ok: boolean; title: string; contentMd: string; tbEdited: boolean }>(
        `/api/articles/${readingArticle.articleId}/vi-edit`,
        { title: viEditTitle, contentMd: viEditBody },
      )
      setViEntries((prev) => ({
        ...prev,
        [readingArticle.articleId]: {
          status: "done",
          title: res.title,
          contentMd: res.contentMd,
          review: null, // báo cáo soát cũ không còn đúng cho văn bản mới
          reviewError: null,
          tbEdited: true,
        },
      }))
      setViEditDirty(false)
      setViEditing(false)
      toast({
        title: "Đã lưu bản dịch TB biên tập",
        description: "Bấm Duyệt tại Cổng 2 — pha đăng sẽ dùng đúng bản tiếng Việt này (không dịch lại, không soát tự động).",
      })
    } catch (e) {
      setViEditError((e as Error).message)
    } finally {
      setViEditSaving(false)
    }
  }

  // UI-27 — áp settings vừa lưu vào đúng thẻ trong state gates (không refetch /api/gates);
  // categories (cờ lĩnh vực — tab Blogger) cũng được cập nhật luôn trên thẻ
  function applyArticleSettings(articleId: string, settings: ArticleSettings, categories?: string[]) {
    setGates((prev) =>
      prev
        ? {
            ...prev,
            gate2: prev.gate2.map((a) =>
              a.articleId === articleId ? { ...a, settings, ...(categories ? { categories } : {}) } : a,
            ),
          }
        : prev,
    )
  }

  // UI-28 — áp settings đề tài vừa lưu vào đúng thẻ Cổng 1 trong state gates
  function applyProjectSettings(projectId: string, settings: ArticleSettings) {
    setGates((prev) =>
      prev ? { ...prev, gate1: prev.gate1.map((c) => (c.projectId === projectId ? { ...c, settings } : c)) } : prev,
    )
  }

  // 29/11 — áp gán sách vừa lưu (dialog Dự án) vào đúng thẻ Cổng 1 trong state gates
  function applyProjectAssignment(projectId: string, assignment: CharterBookAssignment) {
    setGates((prev) =>
      prev
        ? { ...prev, gate1: prev.gate1.map((c) => (c.projectId === projectId ? { ...c, ...assignment } : c)) }
        : prev,
    )
    toast({
      title: assignment.book ? "Đã gán đề tài vào dự án sách" : "Đã bỏ gán sách cho đề tài",
      description: assignment.book
        ? `${assignment.chapter ? `Chương "${assignment.chapter.title}"` : "Agent sẽ tự chọn chương khớp chủ đề"} của "${assignment.book.title}" — bài duyệt Cổng 2 sẽ tự động vào chương cần thiết.`
        : "Đề tài trở lại bài thường — không nằm trong module Dự án.",
    })
  }

  // BB 29 · UI-ENRICH — lượt enrich xong: làm mới thẻ + xoá cache bản dịch VI
  // (nội dung bài đã đổi — bản dịch cũ hết hiệu lực, TB bấm Song ngữ sẽ dịch lại)
  function handleEnrichFinished(articleId: string) {
    setViEntries((prev) => {
      if (!(articleId in prev)) return prev
      const next = { ...prev }
      delete next[articleId]
      return next
    })
    void loadGates()
    void refreshOverview()
  }

  async function decide(target: DecisionTarget, decision: Decision, note?: string): Promise<boolean> {
    setBusyId(target.entityId)
    setBusyAction(decision)
    setSubmitting(true)
    try {
      const body: { gate: 1 | 2; entityId: string; decision: Decision; note?: string } = {
        gate: target.gate,
        entityId: target.entityId,
        decision,
      }
      if (note && note.trim()) body.note = note.trim()
      const res = await apiPost<GateDecisionResult>("/api/gates", body)
      toast({
        title: "Đã ghi phán quyết",
        description: res.effects.length > 0 ? res.effects.join("; ") : `Cổng ${target.gate} — ${decision} đã ghi vào sổ cổng.`,
      })
      // Xoá thẻ khỏi list cục bộ, rồi refetch gates + overview (badge sidebar) cho chắc
      setGates((prev) =>
        prev
          ? {
              ...prev,
              gate1: target.gate === 1 ? prev.gate1.filter((c) => c.projectId !== target.entityId) : prev.gate1,
              gate2: target.gate === 2 ? prev.gate2.filter((a) => a.articleId !== target.entityId) : prev.gate2,
            }
          : prev,
      )
      void loadGates()
      void refreshOverview()
      return true
    } catch (e) {
      toast({
        title: "Không ghi được phán quyết",
        description: (e as Error).message,
        variant: "destructive",
      })
      return false
    } finally {
      setBusyId(null)
      setBusyAction(null)
      setSubmitting(false)
    }
  }

  function openChanges(t: DecisionTarget) {
    setChangesNote("")
    setChangesError(null)
    setChangesTarget(t)
  }

  function closeChanges() {
    setChangesTarget(null)
    setChangesNote("")
    setChangesError(null)
  }

  async function submitChanges() {
    if (!changesTarget) return
    if (!changesNote.trim()) {
      setChangesError("Cần ghi chú để pipeline/Scout hiểu điều cần sửa.")
      return
    }
    const ok = await decide(changesTarget, "request_changes", changesNote)
    if (ok) closeChanges()
  }

  function openReject(t: DecisionTarget) {
    setRejectNote("")
    setRejectTarget(t)
  }

  function closeReject() {
    setRejectTarget(null)
    setRejectNote("")
  }

  // FIX rà soát 11/2026: đóng dialog SAU khi thành công — trước đây đóng trước
  // khi await, POST lỗi là mất trắng ghi chú TB đã gõ.
  async function submitReject() {
    const t = rejectTarget
    if (!t) return
    const ok = await decide(t, "reject", rejectNote)
    if (ok) closeReject()
  }

  const counts = {
    gate1: gates?.gate1.length ?? overview?.gates?.gate1 ?? 0,
    gate2: gates?.gate2.length ?? overview?.gates?.gate2 ?? 0,
  }

  if (!gates && loading) return <QueueSkeleton />
  if (!gates && error) {
    return (
      <div className="max-w-6xl mx-auto w-full">
        <Alert variant="destructive">
          <AlertTitle>Không tải được hàng chờ duyệt</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>{error}</span>
            <Button variant="outline" size="sm" className="w-fit" onClick={() => void loadGates()}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  const emptyDesc =
    "Pipeline tự chạy theo cron 8 lượt/ngày giờ VN — khi charter/bài mới sẵn sàng sẽ hiện tại đây để TB duyệt."

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4 md:space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4 md:gap-4">
        <TabsList className="grid h-auto w-full grid-cols-3 p-1">
          <TabsTrigger value="gate1" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 1
              <CountBadge n={counts.gate1} />
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Đề tài/Dự án</span>
          </TabsTrigger>
          <TabsTrigger value="gate2" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 2
              <CountBadge n={counts.gate2} />
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Bài viết</span>
          </TabsTrigger>
          <TabsTrigger value="gate3" className="h-auto flex-col gap-0.5 py-2">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm">
              Cổng 3
              <Badge variant="secondary" className="text-[10px]">
                Phase 2
              </Badge>
            </span>
            <span className="text-[10px] font-normal text-muted-foreground">Sách</span>
          </TabsTrigger>
        </TabsList>

        {loading && gates && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            Đang làm mới hàng chờ…
          </p>
        )}

        {/* ── CỔNG 1 · Charter đề tài ─────────────────────────────────────── */}
        <TabsContent value="gate1" className="space-y-4 md:space-y-4">
          {gates && gates.gate1.length > 0 ? (
            <>
              {gates.gate1.slice(g1Pager.start, g1Pager.end).map((c) => (
                <CharterCardItem
                  key={c.projectId}
                  charter={c}
                  busyId={busyId}
                  busyAction={busyAction}
                  onApprove={(t) => void decide(t, "approve")}
                  onRequestChanges={openChanges}
                  onReject={openReject}
                  onOpenSettings={() => setSettingsCharter(c)}
                  onOpenProject={() => setProjectCharter(c)}
                />
              ))}
              <Pager page={g1Pager.page} pages={g1Pager.pages} total={g1Pager.total} onPage={g1Pager.setPage} />
            </>
          ) : (
            <EmptyGate icon={ClipboardCheck} title="Cổng 1 — Không có gì chờ duyệt" desc={emptyDesc} />
          )}
        </TabsContent>

        {/* ── CỔNG 2 · Bài viết ───────────────────────────────────────────── */}
        <TabsContent value="gate2" className="space-y-4 md:space-y-4">
          {gates && gates.gate2.length > 0 ? (
            <>
              {gates.gate2.slice(g2Pager.start, g2Pager.end).map((a) => (
                <ArticleCardItem
                  key={a.articleId}
                  article={a}
                  busyId={busyId}
                  busyAction={busyAction}
                  onApprove={(t) => void decide(t, "approve")}
                  onRequestChanges={openChanges}
                  onReject={openReject}
                  onReadFull={() => setReadingArticle(a)}
                  onOpenSettings={() => setSettingsArticle(a)}
                  onEnrich={() => setEnrichArticle(a)}
                />
              ))}
              <Pager page={g2Pager.page} pages={g2Pager.pages} total={g2Pager.total} onPage={g2Pager.setPage} />
            </>
          ) : (
            <EmptyGate icon={Newspaper} title="Cổng 2 — Không có gì chờ duyệt" desc={emptyDesc} />
          )}
        </TabsContent>

        {/* ── CỔNG 3 · Sách (Phase 2) ─────────────────────────────────────── */}
        <TabsContent value="gate3">
          <EmptyGate
            icon={BookOpen}
            title="Cổng 3 · Sách — Phase 2"
            desc="Book Binder + Leanpub thuộc Phase 2 — nhịp 1–2 tháng/lần (BB 2)."
            note={gates?.gate3Note ?? null}
          />
        </TabsContent>
      </Tabs>

      {/* ── Dialog đọc toàn bài (BB 25.3) — duyệt cuối phải đọc được hết ──── */}
      {/* UI-27: nút Song ngữ EN|VI — bản VI để TB đọc duyệt, bản EN là bản đăng */}
      {/* FIX rà soát 11/2026: DialogContent thêm max-h + cuộn được — chế độ song
          ngữ mobile xếp 2 pane dọc từng tràn viewport, đầu/đuôi bài không đọc tới */}
      <Dialog
        open={readingArticle !== null}
        onOpenChange={(o) => {
          if (!o) {
            // 24/11 — còn thay đổi bản VI chưa Lưu → chặn đóng, hiện AlertDialog xác nhận
            if (viEditDirty) {
              setViEditDiscardAction("close-dialog")
              setViEditDiscardWarn(true)
              return
            }
            setReadingArticle(null)
          }
        }}
      >
        <DialogContent className={(bilingual ? "w-[95vw] sm:max-w-6xl" : "max-w-3xl") + " max-h-[92dvh] overflow-y-auto"}>
          <DialogHeader className="text-left">
            <DialogTitle className="leading-snug">{readingArticle?.title}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {readingArticle?.projectCode && <span className="font-mono">{readingArticle.projectCode}</span>}
              <span>{fmtNumber(readingArticle?.wordCount ?? 0)} từ</span>
              <span aria-hidden>·</span>
              <span>{readingArticle?.lang === "vi" ? "Tiếng Việt" : "Tiếng Anh"}</span>
              <span aria-hidden>·</span>
              <span>Bản gốc đầy đủ — hãy đọc kỹ trước khi phán quyết Cổng 2.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={bilingual ? "default" : "outline"}
              size="sm"
              onClick={() => setBilingual((b) => !b)}
              aria-pressed={bilingual}
              aria-label="Bật/tắt chế độ song ngữ Anh–Việt"
              className="gap-1.5"
            >
              <Languages className="size-4" aria-hidden />
              Song ngữ EN | VI
            </Button>
            <p className="text-xs text-muted-foreground">Bản tiếng Việt để TB đọc duyệt — TB có thể tự biên tập bản VI (bản đã Lưu là bản đăng VI). Bản gốc tiếng Anh là bản đăng Medium.</p>
          </div>
          {bilingual ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Pane trái — bản gốc tiếng Anh (bản đăng) */}
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tiếng Anh — bản gốc</p>
                <ScrollArea className="max-h-[62dvh] rounded-lg border bg-paper px-4 py-3">
                  <Reader contentMd={readingArticle?.contentMd ?? ""} className="reader-queue" />
                </ScrollArea>
              </div>
              {/* Pane phải — bản dịch VI để TB duyệt (dịch + VI-REVIEWER soát, cache theo bài) */}
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tiếng Việt — bản dịch để duyệt</p>
                  {/* 24/11 — badge bản VI do TB tự biên tập: bản CHÍNH, không bị soi/vá tự động */}
                  {readingVi?.status === "done" && readingVi.tbEdited ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                      title="Bản dịch này do TB tự biên tập và đã Lưu — pha đăng dùng đúng bản này (không dịch lại, không soát tự động)."
                    >
                      <SquarePen className="size-3" aria-hidden />
                      Bản VI do TB biên tập
                    </span>
                  ) : readingVi?.status === "done" && readingVi.review ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        readingVi.review.fixesApplied.length > 0
                          ? "border-chart-4/40 bg-chart-4/10 text-chart-4"
                          : "border-border bg-muted text-muted-foreground",
                      )}
                      title={(readingVi.review.fixesApplied ?? []).map((f) => `${f.find} → ${f.replace} (${f.note})`).join("\n")}
                    >
                      <BadgeCheck className="size-3" aria-hidden />
                      VI-REVIEWER ·{" "}
                      {readingVi.review.fixesApplied.length > 0
                        ? `đã sửa ${readingVi.review.fixesApplied.length} chỗ${readingVi.review.titleFixed ? " (có tiêu đề)" : ""}`
                        : "không phát hiện lỗi"}
                    </span>
                  ) : readingVi?.status === "done" && readingVi.reviewError ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600" title={readingVi.reviewError}>
                      <TriangleAlert className="size-3" aria-hidden />
                      VI-REVIEWER chưa soát được
                    </span>
                  ) : null}
                </div>
                {readingVi?.status === "done" && !viEditing && !readingVi.tbEdited && (readingVi.review || readingVi.reviewError) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 px-2 text-xs"
                      onClick={() => readingArticle && void reReviewVi(readingArticle.articleId)}
                    >
                      <RotateCw className="size-3.5" aria-hidden />
                      Soát lại bản dịch
                    </Button>
                    {readingVi.review && readingVi.review.fixesSkipped.length > 0 && (
                      <p className="text-[11px] text-muted-foreground/80">{readingVi.review.fixesSkipped.length} vá không khớp văn bản đã bỏ qua</p>
                    )}
                  </div>
                )}
                {/* 24/11 — nút bật chế độ TB tự biên tập bản VI (luôn sẵn khi đã có bản dịch) */}
                {readingVi?.status === "done" && !viEditing && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" onClick={startViEdit}>
                      <SquarePen className="size-3.5" aria-hidden />
                      {readingVi.tbEdited ? "Chỉnh sửa lại bản VI" : "Chỉnh sửa bản dịch"}
                    </Button>
                  </div>
                )}
                {readingVi?.status === "done" && viEditing ? (
                  /* 24/11 — EDITOR TB BIÊN TẬP BẢN VI: sửa tiêu đề + nội dung Markdown,
                     Lưu xuống contentVi (bản chính — pha đăng dùng đúng bản này) */
                  <div className="space-y-2" role="group" aria-label="Chỉnh sửa bản dịch tiếng Việt">
                    <Input
                      value={viEditTitle}
                      onChange={(e) => {
                        setViEditTitle(e.target.value)
                        setViEditDirty(true)
                      }}
                      placeholder="Tiêu đề bản tiếng Việt"
                      aria-label="Tiêu đề bản dịch tiếng Việt"
                    />
                    <Textarea
                      value={viEditBody}
                      onChange={(e) => {
                        setViEditBody(e.target.value)
                        setViEditDirty(true)
                      }}
                      placeholder="Nội dung bản tiếng Việt (Markdown)"
                      aria-label="Nội dung bản dịch tiếng Việt (Markdown)"
                      className="h-[48dvh] resize-y font-mono text-[13px] leading-relaxed"
                      spellCheck={false}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" className="gap-1.5" onClick={() => void saveViEdit()} disabled={!viEditDirty || viEditSaving}>
                        {viEditSaving ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
                        Lưu bản dịch đã sửa
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (viEditDirty) {
                            setViEditDiscardAction("cancel-edit")
                            setViEditDiscardWarn(true)
                            return
                          }
                          setViEditing(false)
                        }}
                      >
                        Huỷ
                      </Button>
                      {viEditDirty && (
                        <p className="text-xs text-amber-600 dark:text-amber-400">Có thay đổi chưa lưu — bấm Duyệt ở thẻ bài sẽ dùng bản ĐÃ LƯU.</p>
                      )}
                      {!viEditDirty && <p className="text-xs text-muted-foreground">Sửa ở trên rồi bấm Lưu — bản VI đã lưu là bản đăng VI.</p>}
                    </div>
                    {viEditError && <p className="text-xs text-destructive" role="alert">{viEditError}</p>}
                  </div>
                ) : readingVi?.status === "done" ? (
                  <ScrollArea className="max-h-[62dvh] rounded-lg border bg-paper px-4 py-3">
                    <Reader contentMd={readingVi.contentMd ?? ""} className="reader-queue" />
                  </ScrollArea>
                ) : readingVi?.status === "error" ? (
                  <div
                    className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-destructive/40 px-4 py-10 text-center"
                    role="alert"
                  >
                    <p className="text-sm text-destructive">Không dịch được bài{readingVi.error ? `: ${readingVi.error}` : ""}</p>
                    <Button variant="outline" size="sm" onClick={() => readingArticle && void loadVi(readingArticle.articleId)}>
                      Thử lại
                    </Button>
                  </div>
                ) : (
                  <div
                    className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center"
                    role="status"
                    aria-live="polite"
                  >
                    <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden />
                    {readingVi?.phase === "reviewing" ? (
                      <>
                        <p className="text-sm text-muted-foreground">TRANSLATION-REVIEWER đang soát bản dịch…</p>
                        <p className="text-xs text-muted-foreground/80">Soát chính tả, thuật ngữ, ngữ pháp, nghĩa — có thể mất 1–2 phút.</p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">Đang dịch bài cho TB đọc…</p>
                        <p className="text-xs text-muted-foreground/80">LLM dịch toàn bài rồi VI-REVIEWER soát — có thể mất 2–4 phút.</p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <ScrollArea className="max-h-[62dvh] rounded-lg border bg-paper px-4 py-3">
              <Reader contentMd={readingArticle?.contentMd ?? ""} className="reader-queue" />
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      {/* ── AlertDialog bỏ thay đổi chưa lưu (24/11 — editor bản VI) ─────────── */}
      <AlertDialog open={viEditDiscardWarn} onOpenChange={(o) => (!o ? setViEditDiscardWarn(false) : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bỏ thay đổi bản dịch chưa lưu?</AlertDialogTitle>
            <AlertDialogDescription>
              Bản tiếng Việt đang sửa có thay đổi chưa Lưu. Tiếp tục sẽ MẤT các chỉnh sửa vừa gõ — bản VI giữ nguyên phiên bản đã lưu gần nhất.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tiếp tục chỉnh</AlertDialogCancel>
            <AlertDialogAction onClick={() => discardViEdit(viEditDiscardAction)}>
              {viEditDiscardAction === "close-dialog" ? "Bỏ và đóng" : "Bỏ chỉnh sửa"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Dialog Cài đặt bài (UI-27 · BB 27) — spec riêng từng bài tại Cổng 2 ── */}
      <ArticleSettingsDialog
        article={settingsArticle}
        onOpenChange={(o) => (!o ? setSettingsArticle(null) : undefined)}
        onSaved={applyArticleSettings}
      />

      {/* ── Dialog Cài đặt đề tài (UI-28 · BB 27) — spec riêng từng đề tài tại Cổng 1 ── */}
      <CharterSettingsDialog
        charter={settingsCharter}
        onOpenChange={(o) => (!o ? setSettingsCharter(null) : undefined)}
        onSaved={applyProjectSettings}
      />

      {/* ── Dialog DỰ ÁN SÁCH (29/11) — nút Dự án tại Cổng 1: gán đề tài vào cuốn sách ── */}
      <CharterProjectDialog
        charter={projectCharter}
        onOpenChange={(o) => (!o ? setProjectCharter(null) : undefined)}
        onSaved={applyProjectAssignment}
      />

      {/* ── Dialog Nghiên cứu bổ sung (BB 29 · UI-ENRICH) — agent ENRICHER chạy nền ── */}
      <EnrichDialog
        article={enrichArticle}
        onOpenChange={(o) => (!o ? setEnrichArticle(null) : undefined)}
        onFinished={handleEnrichFinished}
      />

      {/* ── Dialog "Yêu cầu sửa" (BB 25.3) — ghi chú bắt buộc ───────────────── */}
      <Dialog open={changesTarget !== null} onOpenChange={(o) => (!o ? closeChanges() : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yêu cầu sửa — {changesTarget?.label}</DialogTitle>
            <DialogDescription>
              {changesTarget?.gate === 1
                ? "Ghi chú được kèm vào charterNote — charter GIỮ LẠI tại Cổng 1, TB phán quyết lại khi đã chỉnh (fix rà soát 11/2026)."
                : "Ghi chú được ghép vào cài đặt bài — pipeline viết lại chính bài này (giữ cài đặt TB) ở lượt research sau."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Textarea
              value={changesNote}
              onChange={(e) => {
                setChangesNote(e.target.value)
                setChangesError(null)
              }}
              placeholder="VD: Siết câu hỏi 2 — yêu cầu tiêu chí báo cáo sensitivity; giữ phạm vi 2018–2025; thêm 1 nguồn mồi 2024…"
              className="min-h-28"
              aria-label="Ghi chú cho pipeline/Scout"
            />
            {changesError && <p className="text-xs text-destructive">{changesError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeChanges} disabled={submitting}>
              Huỷ
            </Button>
            <Button onClick={() => void submitChanges()} disabled={submitting || !changesNote.trim()}>
              {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <SquarePen className="size-4" aria-hidden />}
              Gửi yêu cầu sửa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── AlertDialog "Từ chối" — xác nhận + ghi chú tuỳ chọn ─────────────── */}
      <AlertDialog open={rejectTarget !== null} onOpenChange={(o) => (!o ? closeReject() : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Từ chối — {rejectTarget?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              Phán quyết sẽ ghi vào sổ cổng{rejectTarget?.gate === 1 ? " và charter chuyển thành từ chối" : " và bài chuyển thành từ chối"}. Có thể
              kèm ghi chú (không bắt buộc).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Lý do từ chối (tuỳ chọn)…"
            className="min-h-20"
            aria-label="Ghi chú khi từ chối"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Huỷ</AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button variant="destructive" onClick={submitReject} disabled={submitting}>
                {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <X className="size-4" aria-hidden />}
                Từ chối
              </Button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Components phụ
// ─────────────────────────────────────────────────────────────────────────────

function CountBadge({ n }: { n: number }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "px-1.5 tabular-nums text-[10px]",
        n > 0 ? "border-chart-4/40 bg-chart-4/10 text-chart-4" : "bg-paper text-muted-foreground",
      )}
    >
      {n}
    </Badge>
  )
}

function EmptyGate({
  icon: Icon,
  title,
  desc,
  note,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  desc: string
  note?: string | null
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
          <Icon className="size-6" aria-hidden />
        </span>
        <p className="font-medium">{title}</p>
        <p className="max-w-md text-sm text-muted-foreground">{desc}</p>
        {note && <p className="max-w-md text-xs text-muted-foreground/80">{note}</p>}
      </CardContent>
    </Card>
  )
}

// 3 nút phán quyết dùng chung cho charter + bài — disable cả 3 khi 1 đang chạy.
// preActions: nút phụ (Cài đặt / Đọc toàn bài) đứng CÙNG HÀNG, TRƯỚC các nút
// phán quyết — TB chuẩn bị (đọc, chỉnh spec) xong mới phán quyết (UI-28).
function GateActions({
  target,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
  note,
  preActions,
}: {
  target: DecisionTarget
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
  note?: string
  preActions?: React.ReactNode
}) {
  const busy = busyId !== null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {preActions}
        <Button onClick={() => onApprove(target)} disabled={busy}>
          {busyId === target.entityId && busyAction === "approve" ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Check className="size-4" aria-hidden />
          )}
          Duyệt
        </Button>
        <Button variant="outline" onClick={() => onRequestChanges(target)} disabled={busy}>
          <SquarePen className="size-4" aria-hidden />
          Yêu cầu sửa
        </Button>
        <Button
          variant="outline"
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => onReject(target)}
          disabled={busy}
        >
          <X className="size-4" aria-hidden />
          Từ chối
        </Button>
      </div>
      {note && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {note}
        </p>
      )}
    </div>
  )
}

// ── Thẻ charter (Cổng 1) — 6 trường charter ──────────────────────────────────

function CharterCardItem({
  charter,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
  onOpenSettings,
  onOpenProject,
}: {
  charter: CharterCard
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
  onOpenSettings: () => void
  onOpenProject: () => void
}) {
  const llmPct = charter.llmBudget > 0 ? Math.min(100, (charter.llmUsed / charter.llmBudget) * 100) : 0
  const target: DecisionTarget = { gate: 1, entityId: charter.projectId, label: charter.code }
  return (
    <Card className="gap-4">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-primary font-semibold text-primary-foreground">{charter.code}</Badge>
          <StatusBadge status={charter.gate?.decision ?? "pending"} />
          <span className="text-xs text-muted-foreground">đề xuất {relTime(charter.createdAt)}</span>
        </div>
        <CardTitle className="text-base leading-snug md:text-lg">{charter.title ?? "Đề tài chưa đặt tên"}</CardTitle>
        <div className="flex flex-wrap items-center gap-1.5">
          <DomainBadge domain={charter.domain} />
          <TierBadge tier={charter.productType} />
          {/* 29/11 — đề tài đã gán vào dự án sách (nút Dự án) — TB thấy ngay gán ở đâu */}
          {charter.book && (
            <Badge
              variant="outline"
              className="gap-1 border-chart-2/40 bg-chart-2/10 text-[11px] font-medium text-chart-2"
              title={`Đề tài thuộc dự án sách: ${charter.book.title}`}
            >
              <BookMarked className="size-3" aria-hidden />
              {charter.book.title}
              {charter.chapter ? ` · ${charter.chapter.title}` : " · tự chọn chương"}
            </Badge>
          )}
        </div>
        {charter.charterNote && (
          <p className="rounded-lg bg-accent/50 p-3 text-sm italic text-foreground/80">{charter.charterNote}</p>
        )}
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 md:grid-cols-2 md:gap-4">
          {/* ① Câu hỏi nghiên cứu */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">① Câu hỏi nghiên cứu</h4>
            <ul className="space-y-1.5">
              {charter.researchQuestions.map((q, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Badge variant="outline" className={cn("shrink-0 bg-paper text-muted-foreground", QTYPE_TONE[q.type])}>
                    {q.type}
                  </Badge>
                  <p className="text-sm leading-snug">{q.q}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* ② Phạm vi */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">② Phạm vi</h4>
            <p className="flex items-start gap-1.5 text-sm leading-snug">
              <Check className="mt-0.5 size-4 shrink-0 text-chart-2" aria-hidden />
              <span>
                <span className="font-medium text-chart-2">Trong: </span>
                {charter.scopeIn}
              </span>
            </p>
            <p className="flex items-start gap-1.5 text-sm leading-snug">
              <X className="mt-0.5 size-4 shrink-0 text-chart-4" aria-hidden />
              <span>
                <span className="font-medium text-chart-4">Ngoài: </span>
                {charter.scopeOut}
              </span>
            </p>
          </section>

          {/* ③ Từ khoá */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">③ Từ khoá</h4>
            <div className="flex flex-wrap gap-1.5">
              {charter.keywords.map((k) => (
                <Badge key={k} variant="outline" className="bg-paper text-muted-foreground">
                  {k}
                </Badge>
              ))}
            </div>
          </section>

          {/* ④ Nguồn mồi */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">④ Nguồn mồi</h4>
            <ul className="space-y-2">
              {charter.seedSources.map((s, i) => (
                <li key={i} className="text-sm">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {s.title}
                    {s.doi && (
                      <a
                        href={`https://doi.org/${s.doi}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-xs font-normal text-primary hover:underline"
                        aria-label={`Mở DOI nguồn mồi "${s.title}"`}
                      >
                        <ExternalLink className="size-3" aria-hidden />
                        doi.org
                      </a>
                    )}
                  </p>
                  {s.why && <p className="text-xs italic text-muted-foreground">{s.why}</p>}
                </li>
              ))}
            </ul>
          </section>

          {/* ⑤ Mốc */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">⑤ Mốc</h4>
            <ul className="space-y-1">
              {charter.milestones.map((m, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  {m.done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-chart-2" aria-hidden />
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted-foreground/50" aria-hidden />
                  )}
                  <span className={cn("flex-1", !m.done && "text-muted-foreground")}>{m.name}</span>
                  <Badge variant="outline" className="bg-paper text-[10px] tabular-nums text-muted-foreground">
                    {m.target}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>

          {/* ⑥ Trần LLM */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">⑥ Trần LLM</h4>
            <Progress value={llmPct} className="h-2" aria-label={`Trần LLM: đã dùng ${charter.llmUsed}/${charter.llmBudget}`} />
            <p className="text-xs tabular-nums text-muted-foreground">
              {fmtNumber(charter.llmUsed)} lệnh gọi / trần {fmtNumber(charter.llmBudget)} — chống vòng lặp (C2)
            </p>
          </section>
        </div>
      </CardContent>
      <Separator />
      <CardFooter>
        <GateActions
          target={target}
          busyId={busyId}
          busyAction={busyAction}
          onApprove={onApprove}
          onRequestChanges={onRequestChanges}
          onReject={onReject}
          preActions={
            <>
              <Button
                variant="outline"
                onClick={onOpenSettings}
                className="gap-2"
                title={charter.settings.savedAt ? "TB đã lưu cài đặt riêng cho đề tài này" : "Đặt khung số từ, câu hỏi, ý khai thác, ghi chú cho đề tài"}
              >
                <Settings2 className="size-4" aria-hidden />
                Cài đặt
                {charter.settings.savedAt && (
                  <span className="size-1.5 rounded-full bg-chart-2" aria-hidden title="Đã lưu cài đặt riêng" />
                )}
              </Button>
              {/* 29/11 — NÚT DỰ ÁN: gán đề tài vào cuốn sách (+ chương) — bài duyệt
                  Cổng 2 tự động vào chương cần thiết của sách đã chọn */}
              <Button
                variant="outline"
                onClick={onOpenProject}
                className="gap-2"
                title="Gán đề tài này vào dự án sách — bài duyệt Cổng 2 sẽ tự động vào chương phù hợp của sách"
              >
                <BookMarked className="size-4" aria-hidden />
                Dự án
                {charter.book && <span className="size-1.5 rounded-full bg-chart-2" aria-hidden title="Đã gán vào sách" />}
              </Button>
            </>
          }
          note="Cài đặt đề tài chỉ đạo pipeline: truy vấn nguồn theo câu hỏi, dàn ý, khung số từ, ý khai thác + ghi chú cho Writer khi viết bài mới. Nút Dự án gán đề tài vào cuốn sách: bài duyệt Cổng 2 sẽ tự vào chương phù hợp của sách đấy."
        />
      </CardFooter>
    </Card>
  )
}

// ── Thẻ bài (Cổng 2) — BB 25.3: TB KHÔNG cần thấy R1/R2/R3 chi tiết.
// Chỉ cần: hội đồng đạt chưa (ngưỡng ≥8.0), đối chiếu claim→DOI, và ĐỌC TOÀN BÀI
// trước khi phán quyết — Cổng 2 là duyệt cuối trước khi đăng thật lên Blogger.

function ArticleCardItem({
  article,
  busyId,
  busyAction,
  onApprove,
  onRequestChanges,
  onReject,
  onReadFull,
  onOpenSettings,
  onEnrich,
}: {
  article: ArticleCard
  busyId: string | null
  busyAction: Decision | null
  onApprove: (t: DecisionTarget) => void
  onRequestChanges: (t: DecisionTarget) => void
  onReject: (t: DecisionTarget) => void
  onReadFull: () => void
  onOpenSettings: () => void
  onEnrich: () => void
}) {
  const target: DecisionTarget = { gate: 2, entityId: article.articleId, label: article.title }
  return (
    <Card className="gap-4">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-lg font-semibold leading-snug">{article.title}</CardTitle>
          {article.avgScore != null && <ScoreBadge score={article.avgScore} total={10} className="mt-0.5 shrink-0 text-base" />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={article.status} />
          <TierBadge tier={article.tier} />
          <LangBadge lang={article.lang} />
          {article.categories.map((k) => (
            <Badge key={k} variant="outline" className="border-primary/30 bg-primary/5 text-[11px] font-medium text-primary">
              {CATEGORY_LABELS[k as CategoryKey]?.vi ?? k}
            </Badge>
          ))}
          {article.projectCode && (
            <Badge variant="outline" className="bg-paper font-mono text-[11px] text-muted-foreground">
              {article.projectCode}
            </Badge>
          )}
          {article.wordCount != null && (
            <span className="text-xs tabular-nums text-muted-foreground">{fmtNumber(article.wordCount)} từ</span>
          )}
        </div>
        {article.writtenBy && (
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            Viết bởi agent <span className="font-medium text-foreground/80">{article.writtenBy.role}</span>
            <span aria-hidden>·</span> {article.writtenBy.action} <span aria-hidden>·</span> {relTime(article.writtenBy.at)}
          </p>
        )}
        {article.summary && <p className="line-clamp-2 text-sm text-muted-foreground">{article.summary}</p>}
      </CardHeader>

      <CardContent className="space-y-4 md:space-y-4">
        {/* Tóm tắt hội đồng chấm mù — KHÔNG liệt kê từng reviewer (TB không cần) */}
        <ReviewSummaryStrip article={article} />

        {/* Đối chiếu claim → DOI — dàn hàng dọc, hết chồng chữ giữa các cột */}
        {article.claims.length > 0 && <ClaimsList claims={article.claims} />}
      </CardContent>

      <Separator />
      <CardFooter>
        <GateActions
          target={target}
          busyId={busyId}
          busyAction={busyAction}
          onApprove={onApprove}
          onRequestChanges={onRequestChanges}
          onReject={onReject}
          preActions={
            <>
              <Button variant="outline" onClick={onReadFull} className="gap-2">
                <BookOpen className="size-4" aria-hidden />
                Đọc toàn bài
                {article.wordCount != null && <span className="text-xs text-muted-foreground">({fmtNumber(article.wordCount)} từ)</span>}
              </Button>
              <Button
                variant="outline"
                onClick={onOpenSettings}
                className="gap-2"
                title={article.settings.savedAt ? "TB đã lưu cài đặt riêng cho bài này" : "Đặt khung số từ, câu hỏi, ý khai thác, ghi chú cho bài"}
              >
                <Settings2 className="size-4" aria-hidden />
                Cài đặt
                {article.settings.savedAt && <span className="size-1.5 rounded-full bg-chart-2" aria-hidden title="Đã lưu cài đặt riêng" />}
              </Button>
              {/* BB 29 · UI-ENRICH — agent kiểm tra & tự hoàn thiện bài (chạy nền) */}
              <Button
                variant="outline"
                onClick={onEnrich}
                className="gap-2"
                title="Agent kiểm tra: số từ đúng thiết lập chưa, đủ chiều sâu chưa, đủ hấp dẫn chưa, cần bổ sung nội dung gì, đã có ảnh chưa — rồi tự chỉnh sửa bài"
              >
                <Microscope className="size-4" aria-hidden />
                Nghiên cứu bổ sung
              </Button>
            </>
          }
          note="Cổng 2 là duyệt cuối trước khi đăng thật — hãy đọc toàn bài trước khi phán quyết. Cần hoàn thiện thêm: bấm Nghiên cứu bổ sung để agent kiểm tra & tự sửa bài ngay. Duyệt bài → pha PUBLISH tự chạy: dịch VN → đăng Blogger (đã kết nối) + lên kế hoạch Medium."
        />
      </CardFooter>
    </Card>
  )
}

// Tóm tắt 1 dòng về hội đồng chấm mù: đủ ngưỡng chưa, đồng thuận, cảnh báo điểm liệt
function ReviewSummaryStrip({ article }: { article: ArticleCard }) {
  const reviews = article.reviews
  const passCount = reviews.filter((r) => r.verdict).length
  const allPass = reviews.length > 0 && passCount === reviews.length
  const fatalCount = reviews.reduce((s, r) => {
    const fatal = Array.isArray((r.scores as Record<string, unknown>).fatal)
      ? ((r.scores as Record<string, unknown>).fatal as unknown[])
      : []
    return s + fatal.length
  }, 0)
  const avg = article.avgScore
  const meetsThreshold = avg != null && avg >= GATE2_THRESHOLD
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border p-3",
        allPass && meetsThreshold ? "border-chart-2/40 bg-chart-2/5" : "border-chart-4/40 bg-chart-4/5",
      )}
      role="status"
    >
      {allPass && meetsThreshold ? (
        <ShieldCheck className="size-4 shrink-0 text-chart-2" aria-hidden />
      ) : (
        <TriangleAlert className="size-4 shrink-0 text-chart-4" aria-hidden />
      )}
      <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">
        Hội đồng chấm mù{" "}
        <span className="font-normal text-muted-foreground">
          — {passCount}/{reviews.length} đánh giá đạt{avg != null ? ` · trung bình ${avg.toFixed(2)}/10` : ""}
          {avg != null ? (meetsThreshold ? " (đạt ngưỡng 8.0)" : " (dưới ngưỡng 8.0)") : ""}
        </span>
      </p>
      <span className="shrink-0 text-[11px] text-muted-foreground">người chấm ≠ người viết · context cách ly</span>
      {fatalCount > 0 && (
        <Badge variant="destructive" className="shrink-0 gap-1">
          <TriangleAlert className="size-3" aria-hidden />
          {fatalCount} cảnh báo điểm liệt
        </Badge>
      )}
    </div>
  )
}

// Claim → DOI: mỗi claim 1 khối dọc — hết cảnh chữ cột này đè cột kia (BB 25.3)
// FIX BB 29: 1 nguồn có thể đỡ NHIỀU claim (rewrite xuất nhiều claim cùng [n]) →
// key ghép citationNo + index, hết cảnh báo React duplicate key.
// BB 32 (làm lại 15/11 — mất trong reset): THU GỌN mặc định, TB chủ động bấm mới
// mở — thẻ Cổng 2 gọn gàng, danh sách dài không chiếm chỗ.
function ClaimsList({ claims }: { claims: ClaimCard[] }) {
  const [open, setOpen] = useState(false)
  const retractedCount = claims.filter((c) => c.retracted).length
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-2">
      <CollapsibleTrigger
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border bg-paper px-3 py-2 text-left transition-colors hover:bg-accent/60"
        aria-label={`${open ? "Thu gọn" : "Mở"} danh sách đối chiếu claim → nguồn (${claims.length} claim)`}
      >
        {open ? (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Đối chiếu claim → nguồn ({claims.length})
        </span>
        {retractedCount > 0 && (
          <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
            {retractedCount} rút hồi
          </Badge>
        )}
        <span className="ml-auto shrink-0 text-[11px] font-normal text-muted-foreground">
          {open ? "thu gọn" : "bấm để xem chi tiết"}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="space-y-2">
          {claims.map((c, i) => (
            <li
              key={`${c.citationNo}-${i}`}
              className={cn("rounded-lg border bg-paper p-3", c.retracted && "border-destructive/50 bg-destructive/5")}
            >
              <div className="flex items-start gap-2.5">
                <Badge variant="outline" className="shrink-0 bg-card tabular-nums text-muted-foreground">
                  [{c.citationNo}]
                </Badge>
                <p className="min-w-0 flex-1 text-sm leading-relaxed">{c.claimText ?? "—"}</p>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-9 text-xs text-muted-foreground">
                <span className="min-w-0 max-w-full basis-full truncate font-medium text-foreground/80 sm:basis-auto sm:max-w-72" title={c.sourceTitle}>
                  {c.sourceTitle}
                </span>
                {c.venue && (
                  <span className="shrink-0">
                    {c.venue}
                    {c.pubYear != null ? ` · ${c.pubYear}` : ""}
                  </span>
                )}
                {c.trustScore != null && <span className="shrink-0 tabular-nums">độ tin cậy {c.trustScore}</span>}
                {c.retracted && (
                  <Badge variant="destructive" className="shrink-0">
                    RÚT HỒI
                  </Badge>
                )}
                {c.doiUrl ? (
                  <a
                    href={c.doiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-primary transition-opacity hover:opacity-80 hover:underline"
                    aria-label={`Mở DOI của trích dẫn ${c.citationNo}`}
                  >
                    <ExternalLink className="size-3" aria-hidden />
                    doi.org
                  </a>
                ) : (
                  <span className="shrink-0">—</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

function QueueSkeleton() {
  return (
    <div className="max-w-6xl mx-auto w-full space-y-4 md:space-y-4" aria-busy="true" aria-label="Đang tải hàng chờ duyệt">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  )
}
