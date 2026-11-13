"use client"
// DIALOG CÀI ĐẶT BÀI (BB 27 · UI-27) — mở từ nút "Cài đặt" trên thẻ bài Cổng 2.
// Spec riêng từng bài: khung số từ, câu hỏi bài viết trả lời, ý/vấn đề khai thác,
// ghi chú của TB — pipeline tôn trọng spec này khi viết lại (pha Yêu cầu sửa)
// và khi chấm khung độ dài. Khởi tạo từ article.settings (backend đã chuẩn hoá:
// điền sẵn mặc định tier + câu hỏi charter + heading các section).
import { useEffect, useState } from "react"
import { apiPut } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LENGTH_SPECS, tierOf } from "@/lib/standards"
import { LoaderCircle, Plus, Settings2, X } from "lucide-react"
import type { ArticleCard, ArticleSettings } from "@/lib/types"

// Phản hồi PUT /api/articles/[id]/settings — lengthMin/Max có thể null (TB bỏ cả hai
// = quay về mặc định tier); UI áp vào thẻ thì thay null bằng mặc định tier cho khớp
// với bản chuẩn hoá mà GET /api/gates luôn trả.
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
}

// Cắt ngắn tiêu đề cho tên dialog — tiêu đề bài có thể rất dài
function shortTitle(title: string, max = 64): string {
  return title.length > max ? title.slice(0, max - 1).trimEnd() + "…" : title
}

const viNum = (n: number) => n.toLocaleString("vi-VN")

export function ArticleSettingsDialog({
  article,
  onOpenChange,
  onSaved,
}: {
  article: ArticleCard | null
  onOpenChange: (open: boolean) => void
  // Cha thay settings của thẻ tương ứng trong state gates (không refetch /api/gates)
  onSaved: (articleId: string, settings: ArticleSettings) => void
}) {
  const { toast } = useToast()
  const [lengthMin, setLengthMin] = useState("")
  const [lengthMax, setLengthMax] = useState("")
  const [questions, setQuestions] = useState<string[]>([])
  const [angles, setAngles] = useState<string[]>([])
  const [notes, setNotes] = useState("")
  const [lengthError, setLengthError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Khởi tạo từ article.settings mỗi lần mở dialog cho một bài — article prop chỉ
  // đổi identity khi cha set settingsArticle (mở bài khác / mở lại), không đổi khi
  // gates refetch nền nên không phá mất nội dung TB đang sửa dở.
  useEffect(() => {
    if (!article) return
    setLengthMin(article.settings.lengthMin != null ? String(article.settings.lengthMin) : "")
    setLengthMax(article.settings.lengthMax != null ? String(article.settings.lengthMax) : "")
    setQuestions(article.settings.questions)
    setAngles(article.settings.angles)
    setNotes(article.settings.notes)
    setLengthError(null)
  }, [article])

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
    if (!article || saving) return
    const err = validateLength()
    if (err) {
      setLengthError(err)
      return
    }
    setSaving(true)
    try {
      const res = await apiPut<SettingsPutResponse>(`/api/articles/${article.articleId}/settings`, {
        // Bỏ trống cả hai = không ghi đè → backend lưu null → Writer dùng mặc định tier
        lengthMin: lengthMin.trim() === "" ? null : Number(lengthMin.trim()),
        lengthMax: lengthMax.trim() === "" ? null : Number(lengthMax.trim()),
        questions,
        angles,
        notes,
      })
      if (!res.settings) throw new Error("Phản hồi API thiếu bản cài đặt")
      // Thẻ bài (ArticleCard.settings) luôn giữ bản chuẩn hoá — min/max null thì thay
      // bằng mặc định tier, đúng như GET /api/gates trả về khi mở lại màn.
      const spec = LENGTH_SPECS[tierOf(article.tier)]
      const applied: ArticleSettings = {
        savedAt: res.settings.savedAt,
        lengthMin: res.settings.lengthMin ?? spec.min,
        lengthMax: res.settings.lengthMax ?? spec.max,
        questions: res.settings.questions,
        angles: res.settings.angles,
        notes: res.settings.notes,
      }
      onSaved(article.articleId, applied)
      toast({
        title: "Đã lưu cài đặt bài",
        description: "Pipeline sẽ dùng spec này khi viết lại / chấm khung độ dài.",
      })
      onOpenChange(false)
    } catch (e) {
      toast({
        title: "Không lưu được cài đặt bài",
        description: (e as Error).message,
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={article !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="text-left">
          <DialogTitle className="leading-snug">Cài đặt bài — {shortTitle(article?.title ?? "")}</DialogTitle>
          <DialogDescription>
            Spec riêng cho bài này — pipeline tôn trọng khi viết lại. Áp dụng cho pha viết lại (Yêu cầu sửa) và khung chấm độ dài.
          </DialogDescription>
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
              {viNum(LENGTH_SPECS.deep.min)}–{viNum(LENGTH_SPECS.deep.max)} từ — nhập số khác để ghi đè cho riêng bài này.
            </p>
          </section>

          {/* ② Câu hỏi bài viết trả lời */}
          <section className="space-y-2" aria-label="Câu hỏi bài viết trả lời">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">② Câu hỏi bài viết trả lời</h4>
            <StringListEditor
              items={questions}
              onChange={setQuestions}
              inputPlaceholder="Câu hỏi bài viết phải trả lời…"
              itemAriaLabel={(i) => `Câu hỏi ${i}`}
              removeAriaLabel="Xoá câu hỏi"
              addAriaLabel="Thêm câu hỏi"
              addLabel="Thêm câu hỏi"
              emptyText="Chưa có câu hỏi — thêm câu hỏi mà bài viết phải trả lời."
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
              placeholder="Gợi ý, ghi chú, yêu cầu cho Writer khi viết lại — VD: nhấn mạnh cơ chế vì sao, thêm đối chiếu góc nhìn mâu thuẫn…"
              aria-label="Ghi chú của Tổng biên tập cho Writer"
            />
          </section>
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
function StringListEditor({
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
