// Trình đọc serif (mục 9.2): markdown + citations [n] nhấn nhẹ + phụ lục cuối bài
"use client"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

export function Reader({ contentMd, className }: { contentMd: string; className?: string }) {
  // bỏ HTML comment + thẻ canonical (bản dịch VN chèn phần đầu — không hiển thị trong reader)
  const cleaned = contentMd
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<link[^>]*>/g, "")
    .trim()
  return (
    <div className={cn("reader-prose text-foreground/90 text-[1.02rem]", className)}>
      {/* FIX 05/12 (TB chỉ thị): remark-gfm — bảng so sánh số liệu trong bài khoa học
          (cú pháp pipe GFM) trước đây hiện như chuỗi ký tự thô "| Method | …" vì
          react-markdown mặc định KHÔNG parse bảng GFM. Plugin cho phép: bảng,
          strikethrough, task list, autolink. Luồng đăng Blogger đã dùng marked
          gfm:true từ trước nên bản live trên blog luôn hiển thị bảng đúng — patch
          này mang tương đồng cho reader UI. */}
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{cleaned}</ReactMarkdown>
    </div>
  )
}
