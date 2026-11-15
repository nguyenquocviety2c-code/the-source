"use client"
// CORE DIALOG CÀI ĐẶT SPEC dùng chung (BB 27 · UI-28) — Cổng 2 (bài viết) và
// Cổng 1 (đề tài) dùng cùng một khung: ① khung số từ · ② câu hỏi · ③ ý/vấn đề
// khai thác xoay quanh chủ đề · ④ ghi chú của TB. Khác nhau duy nhất: nhãn chữ
// + endpoint lưu (article → /api/articles/[id]/settings, charter →
// /api/projects/[id]/settings). Pipeline tôn trọng spec này: bài → pha viết lại
// (Yêu cầu sửa); đề tài → truy vấn nguồn + dàn ý + viết bài mới.
import { useEffect, useState } from "react"
import { apiPut } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LENGTH_SPECS, tierOf } from "@/lib/standards"
import { CATEGORY_KEYS, CATEGORY_LABELS } from "@/lib/labels"
import { LoaderCircle, Plus, Settings2, X } from "lucide-react"
import type { ArticleSettings } from "@/lib/types"

// Phản hồi PUT settings (bài + đề tài cùng dạng) — lengthMin/Max có thể null
// (TB bỏ cả hai = quay về mặc định tier); UI áp vào thẻ thì thay null bằng mặc
// định tier cho khớp với bản chuẩn hoá mà GET /api/gates luôn trả.
type SettingsPutResponse = {
  ok: boolean
  settings?: {
    savedAt: string | null
    lengthMin: number | null
    lengthMax: number | null
    questions: string[]
    angles: string[]
    notes: string
  }
  categories?: string[]
}

// Đối tượng đang mở dialog — null = đóng
export type SpecSettingsTarget = {
  entityId: string
  label: string // tiêu đề hiển thị trên dialog (bài: title; đề tài: code · title)
  tier: string // quick|deep|series|book_chapter — để lấy mặc định khung số từ
  settings: ArticleSettings // bản chuẩn hoá từ GET /api/gates (prefill)
  categories?: string[] // cờ lĩnh vực — chỉ dùng cho kind="article" (tab Blogger)
}

// Nhãn + endpoint riêng từng loại — ngoài ra toàn bộ form giống hệt nhau
const COPY = {
  article: {
    titlePrefix: "Cài đặt bài",
    description: "Spec riêng cho bài này — pipeline tôn trọng khi viết lại. Áp dụng cho pha viết lại (Yêu cầu sửa) và khung chấm độ dài.",
    section2Heading: "② Câu hỏi bài viết trả lời",
    section2Placeholder: "Câu hỏi bài viết phải trả lời…",
    section2ItemAria: (i: number) => `Câu hỏi ${i}`,
    section2Empty: "Chưa có câu hỏi — thêm câu hỏi mà bài viết phải trả lời.",
    notesPlaceholder: "Gợi ý, ghi chú, yêu cầu cho Writer khi viết lại — VD: nhấn mạnh cơ chế vì sao, thêm đối chiếu góc nhìn mâu thuẫn…",
    notesAriaLabel: "Ghi chú của Tổng biên tập cho Writer",
    savedToastTitle: "Đã lưu cài đặt bài",
    savedToastDesc: "Pipeline sẽ dùng spec này khi viết lại / chấm khung độ dài.",
    failedToastTitle: "Không lưu được cài đặt bài",
    endpoint: (id: string) => `/api/articles/${id}/settings`,
  },
  charter: {
    titlePrefix: "Cài đặt đề tài",
    description:
      "Spec riêng cho đề tài — pipeline dùng khi triển khai: truy vấn nguồn theo câu hỏi, dàn ý, khung số từ, ý khai thác + ghi chú cho Writer khi viết bài mới của đề tài.",
    section2Heading: "② Câu hỏi nghiên cứu",
    section2Placeholder: "Câu hỏi nghiên cứu đề tài phải trả lời…",
    section2ItemAria: (i: number) => `Câu hỏi nghiên cứu ${i}`,
    section2Empty: "Chưa có câu hỏi — thêm câu hỏi nghiên cứu mà đề tài phải trả lời.",
    notesPlaceholder: "Gợi ý, ghi chú cho Researcher/Writer khi triển khai đề tài — VD: khai thác cơ chế nhân quả, đối chiếu góc nhìn phản biện…",
    notesAriaLabel: "Ghi chú của Tổng biên tập cho đề tài",
    savedToastTitle: "Đã lưu cài đặt đề tài",
    savedToastDesc: "Pipeline sẽ dùng spec này khi truy vấn nguồn, dàn ý và viết bài cho đề tài.",
    failedToastTitle: "Không lưu được cài đặt đề tài",
    endpoint: (id: string) => `/api/projects/${id}/settings`,
  },
} as const

// Cắt ngắn tiêu đề cho tên dialog — tiêu đề có thể rất dài
function shortTitle(title: string, max = 64): string {
  return title.length > max ? title.slice(0, max - 1).trimEnd() + "…" : title
}

const viNum = (n: number) => n.toLocaleString("vi-VN")

export function SpecSettingsDialog({
  kind,
  target,
  onOpenChange,
  onSaved,
}: {
  kind: keyof typeof COPY
  target: SpecSettingsTarget | null
  onOpenChange: (open: boolean) => void
  // Cha thay settings của thẻ tương ứng trong state gates (không refetch /api/gates)
  onSaved: (entityId: string, settings: ArticleSettings, categories?: string[]) => void
}) {
  const { toast } = useToast()
  const copy = COPY[kind]
  const [lengthMin, setLengthMin] = useState("")
  const [lengthMax, setLengthMax] = useState("")
  const [questions, setQuestions] = useState<string[]>([])
  const [angles, setAngles] = useState<string[]>([])
  const [notes, setNotes] = useState("")
  const [cats, setCats] = useState<string[]>([])
  const [lengthError, setLengthError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Khởi tạo từ target mỗi lần mở — target chỉ đổi identity khi cha set đối tượng
  // mới (mở bài khác / mở lại), không đổi khi gates refetch nền nên không phá
  // mất nội dung TB đang sửa dở.
  useEffect(() => {
    if (!target) return
    setLengthMin(target.settings.lengthMin != null ? String(target.settings.lengthMin) : "")
    setLengthMax(target.settings.lengthMax != null ? String(target.settings.lengthMax) : "")
    setQuestions(target.settings.questions)
    setAngles(target.settings.angles)
    setNotes(target.settings.notes)
    setCats(target.categories ?? [])
    setLengthError(null)
  }, [target])

  // Validate khung số từ: nếu nhập thì 300 ≤ n ≤ 8.000 (số nguyên) và min ≤ max
  function validateLength(): string | null {
    const min = lengthMin.trim()
    const max = lengthMax.trim()
    const nMin = min === "" ? null : Number(min)
    const nMax = max === "" ? null : Number(max)
    if (nMin !== null && (!Number.isInteger(nMin) || nMin < 300 || nMin > 8000)) {
      return "Số từ tối thiểu phải là số nguyên trong khoảng 300–8.000."
    }
    if (nMax !== null && (!Number.isInteger(nMax) || nMax < 300 || nMax > 8000)) {
      return "Số từ tối đa phải là số nguyên trong khoảng 300–8.000."
    }
    if (nMin !== null && nMax !== null && nMin > nMax) {
      return "Số từ tối thiểu không được lớn hơn số từ tối đa."
    }
    return null
  }

  async function save() {
    if (!target || saving) return
    const err = validateLength()
    if (err) {
      setLengthError(err)
      return
    }
    setSaving(true)
    try {
      const res = await apiPut<SettingsPutResponse>(copy.endpoint(target.entityId), {
        // Bỏ trống cả hai = không ghi đè → backend lưu null → Writer dùng mặc định tier
        lengthMin: lengthMin.trim() === "" ? null : Number(lengthMin.trim()),
        lengthMax: lengthMax.trim() === "" ? null : Number(lengthMax.trim()),
        questions,
        angles,
        notes,
        // Cờ lĩnh vực chỉ gửi cho bài (đề tài dùng domain của charter)
        ...(kind === "article" ? { categories: cats } : {}),
      })
      if (!res.settings) throw new Error("Phản hồi API thiếu bản cài đặt")
      // Thẻ (bài/đề tài) luôn giữ bản chuẩn hoá — min/max null thì thay bằng mặc
      // định tier, đúng như GET /api/gates trả về khi mở lại màn.
      const spec = LENGTH_SPECS[tierOf(target.tier)]
      const applied: ArticleSettings = {
        savedAt: res.settings.savedAt,
        lengthMin: res.settings.lengthMin ?? spec.min,
        lengthMax: res.settings.lengthMax ?? spec.max,
        questions: res.settings.questions,
        angles: res.settings.angles,
        notes: res.settings.notes,
      }
      onSaved(target.entityId, applied, kind === "article" ? (res.categories ?? cats) : undefined)
      toast({ title: copy.savedToastTitle, description: copy.savedToastDesc })
      onOpenChange(false)
    } catch (e) {
      toast({ title: copy.failedToastTitle, description: (e as Error).message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="text-left">
          <DialogTitle className="leading-snug">
            {copy.titlePrefix} — {shortTitle(target?.label ?? "")}
          </DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          {/* ① Khung số từ */}
          <section className="space-y-2" aria-label="Khung số từ">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">① Khung số từ</h4>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="settings-length-min">Tối thiểu (từ)</Label>
                <Input
                  id="settings-length-min"
                  type="number"
                  inputMode="numeric"
                  min={300}
                  max={8000}
                  value={lengthMin}
                  onChange={(e) => {
                    setLengthMin(e.target.value)
                    setLengthError(null)
                  }}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="settings-length-max">Tối đa (từ)</Label>
                <Input
                  id="settings-length-max"
                  type="number"
                  inputMode="numeric"
                  min={300}
                  max={8000}
                  value={lengthMax}
                  onChange={(e) => {
                    setLengthMax(e.target.value)
                    setLengthError(null)
                  }}
                  className="tabular-nums"
                />
              </div>
            </div>
            {lengthError && (
              <p className="text-xs text-destructive" role="alert">
                {lengthError}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Mặc định theo tier: quick {viNum(LENGTH_SPECS.quick.min)}–{viNum(LENGTH_SPECS.quick.max)} từ · deep{" "}
              {viNum(LENGTH_SPECS.deep.min)}–{viNum(LENGTH_SPECS.deep.max)} từ · series{" "}
              {viNum(LENGTH_SPECS.series.min)}–{viNum(LENGTH_SPECS.series.max)} từ — nhập số khác để ghi đè cho riêng{" "}
              {kind === "article" ? "bài này" : "đề tài này"}.
            </p>
          </section>

          {/* ② Câu hỏi */}
          <section className="space-y-2" aria-label={copy.section2Heading}>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{copy.section2Heading}</h4>
            <StringListEditor
              items={questions}
              onChange={setQuestions}
              inputPlaceholder={copy.section2Placeholder}
              itemAriaLabel={copy.section2ItemAria}
              removeAriaLabel="Xoá câu hỏi"
              addAriaLabel="Thêm câu hỏi"
              addLabel="Thêm câu hỏi"
              emptyText={copy.section2Empty}
            />
          </section>

          {/* ③ Ý/vấn đề khai thác xoay quanh chủ đề */}
          <section className="space-y-2" aria-label="Ý/vấn đề khai thác xoay quanh chủ đề">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">③ Ý/vấn đề khai thác xoay quanh chủ đề</h4>
            <StringListEditor
              items={angles}
              onChange={setAngles}
              inputPlaceholder="Ý/vấn đề cần khai thác…"
              itemAriaLabel={(i) => `Ý/vấn đề ${i}`}
              removeAriaLabel="Xoá ý"
              addAriaLabel="Thêm ý"
              addLabel="Thêm ý"
              emptyText="Chưa có ý nào — thêm ý/vấn đề cần khai thác."
            />
          </section>

          {/* ④ Ghi chú của Tổng biên tập */}
          <section className="space-y-2" aria-label="Ghi chú của Tổng biên tập">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">④ Ghi chú của Tổng biên tập</h4>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-28"
              placeholder={copy.notesPlaceholder}
              aria-label={copy.notesAriaLabel}
            />
          </section>

          {/* ⑤ Cờ lĩnh vực — chỉ bài viết (Cổng 2): mỗi cờ = 1 tab Blogger */}
          {kind === "article" && (
            <section className="space-y-2" aria-label="Cờ lĩnh vực - tab trên Blogger">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">⑤ Cờ lĩnh vực (tab trên Blogger)</h4>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Tích cờ nào thì bài (cả bản EN lẫn bản VI) được đăng vào đúng tab đó trên blog — bài liên ngành tích nhiều cờ.
                Mặc định kế thừa lĩnh vực của đề tài.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CATEGORY_KEYS.map((k) => {
                  const checked = cats.includes(k)
                  return (
                    <label
                      key={k}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors hover:bg-muted/50"
                      aria-label={`Cờ lĩnh vực ${CATEGORY_LABELS[k].vi}`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => setCats(v ? [...cats, k] : cats.filter((c) => c !== k))}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium leading-tight">{CATEGORY_LABELS[k].vi}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">{CATEGORY_LABELS[k].en}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {cats.length === 0 && (
                <p className="text-xs text-destructive" role="alert">
                  Chưa tích cờ nào — bài sẽ không hiện ở tab lĩnh vực nào trên Blogger (chỉ tìm thấy qua trang chủ/theo ngôn ngữ).
                </p>
              )}
            </section>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Settings2 className="size-4" aria-hidden />}
            Lưu cài đặt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Danh sách chuỗi edit được — dùng chung cho ② câu hỏi + ③ ý/vấn đề:
// mỗi dòng 1 Input + nút ghost X xoá dòng, cuối là nút thêm; danh sách dài thì scroll.
export function StringListEditor({
  items,
  onChange,
  inputPlaceholder,
  itemAriaLabel,
  removeAriaLabel,
  addAriaLabel,
  addLabel,
  emptyText,
}: {
  items: string[]
  onChange: (next: string[]) => void
  inputPlaceholder: string
  itemAriaLabel: (index: number) => string
  removeAriaLabel: string
  addAriaLabel: string
  addLabel: string
  emptyText: string
}) {
  return (
    <div className="space-y-2">
      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
        {items.length === 0 ? (
          <p className="text-xs italic text-muted-foreground">{emptyText}</p>
        ) : (
          items.map((v, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={v}
                onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={inputPlaceholder}
                aria-label={itemAriaLabel(i + 1)}
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                aria-label={removeAriaLabel}
                className="size-9 shrink-0 text-muted-foreground"
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          ))
        )}
      </div>
      <Button variant="outline" size="sm" onClick={() => onChange([...items, ""])} aria-label={addAriaLabel} className="gap-1.5">
        <Plus className="size-3.5" aria-hidden />
        {addLabel}
      </Button>
    </div>
  )
}
