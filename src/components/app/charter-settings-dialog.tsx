"use client"
// DIALOG CÀI ĐẶT ĐỀ TÀI (BB 27 · UI-28) — mở từ nút "Cài đặt" trên thẻ charter
// Cổng 1 (cùng hàng nút Duyệt/Yêu cầu sửa/Từ chối). Spec riêng từng đề tài:
// khung số từ, câu hỏi nghiên cứu, ý/vấn đề khai thác, ghi chú của TB — pha
// RESEARCH dùng spec này khi triển khai: truy vấn nguồn theo câu hỏi, dàn ý,
// viết bài mới theo khung số từ + ghi chú Writer.
// Toàn bộ form nằm ở SpecSettingsDialog (dùng chung với Cài đặt bài · BB 27).
import { useMemo } from "react"
import { SpecSettingsDialog } from "@/components/app/spec-settings-dialog"
import type { ArticleSettings, CharterCard } from "@/lib/types"

export function CharterSettingsDialog({
  charter,
  onOpenChange,
  onSaved,
}: {
  charter: CharterCard | null
  onOpenChange: (open: boolean) => void
  // Cha thay settings của thẻ tương ứng trong state gates (không refetch /api/gates)
  onSaved: (projectId: string, settings: ArticleSettings) => void
}) {
  // useMemo giữ identity ổn định theo charter (state của cha) — SpecSettingsDialog
  // chỉ re-init khi TB mở đề tài khác / mở lại, không mất nội dung đang sửa dở.
  const target = useMemo(
    () =>
      charter
        ? {
            entityId: charter.projectId,
            label: `${charter.code} · ${charter.title ?? "Đề tài chưa đặt tên"}`,
            tier: charter.productType,
            settings: charter.settings,
          }
        : null,
    [charter],
  )
  return <SpecSettingsDialog kind="charter" target={target} onOpenChange={onOpenChange} onSaved={onSaved} />
}
