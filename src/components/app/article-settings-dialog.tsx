"use client"
// DIALOG CÀI ĐẶT BÀI (BB 27 · UI-27) — mở từ nút "Cài đặt" trên thẻ bài Cổng 2
// (cùng hàng nút Duyệt/Yêu cầu sửa/Từ chối). Spec riêng từng bài: khung số từ,
// câu hỏi bài viết trả lời, ý/vấn đề khai thác, ghi chú của TB — pipeline tôn
// trọng spec này khi viết lại (pha Yêu cầu sửa) và khi chấm khung độ dài.
// Toàn bộ form nằm ở SpecSettingsDialog (dùng chung với Cài đặt đề tài · UI-28).
import { useMemo } from "react"
import { SpecSettingsDialog } from "@/components/app/spec-settings-dialog"
import type { ArticleCard, ArticleSettings } from "@/lib/types"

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
  // useMemo giữ identity ổn định theo article (state của cha) — SpecSettingsDialog
  // chỉ re-init khi TB mở bài khác / mở lại, không mất nội dung đang sửa dở.
  const target = useMemo(
    () =>
      article
        ? { entityId: article.articleId, label: article.title, tier: article.tier, settings: article.settings, categories: article.categories }
        : null,
    [article],
  )
  return <SpecSettingsDialog kind="article" target={target} onOpenChange={onOpenChange} onSaved={onSaved} />
}
