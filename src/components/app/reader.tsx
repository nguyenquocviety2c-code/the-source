// Trình đọc serif (mục 9.2): markdown + citations [n] nhấn nhẹ + phụ lục cuối bài
"use client"
import ReactMarkdown from "react-markdown"
import { cn } from "@/lib/utils"

export function Reader({ contentMd, className }: { contentMd: string; className?: string }) {
  // bỏ HTML comment + thẻ canonical (bản dịch VN chèn phần đầu — không hiển thị trong reader)
  const cleaned = contentMd
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<link[^>]*>/g, "")
    .trim()
  return (
    <div className={cn("reader-prose text-foreground/90 text-[1.02rem]", className)}>
      <ReactMarkdown>{cleaned}</ReactMarkdown>
    </div>
  )
}
