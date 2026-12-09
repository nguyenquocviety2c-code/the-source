// API XUẤT BẢN THẢO SÁCH (09/12/2026 · TB chỉ thị "nút xuất file"):
//   GET /api/books/[bookId]/export?format=pdf|epub|leanpub → tải file về máy
//   · pdf    — HTML in (khổ sách 15.5×23.5cm) → LibreOffice headless → PDF
//   · epub   — EPUB 3 (đọc trên Apple Books/Calibre/kindle app hỗ trợ epub)
//   · leanpub — ZIP manuscript/ theo cấu trúc Leanpub (Book.txt + Markua .md)
// Xuất NGUYÊN TRỌN bản thảo HIỆN CÓ (các mục trống không nằm trong file xuất).
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { exportBook, type ExportFormat } from "@/lib/book-export"

export const dynamic = "force-dynamic"

const FORMATS: ExportFormat[] = ["pdf", "epub", "leanpub"]

export async function GET(req: NextRequest, ctx: { params: Promise<{ bookId: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { bookId } = await ctx.params
  const format = (req.nextUrl.searchParams.get("format") ?? "") as ExportFormat
  if (!FORMATS.includes(format)) {
    return Response.json(
      { error: "Định dạng không hợp lệ — dùng pdf | epub | leanpub" },
      { status: 400 },
    )
  }
  try {
    const out = await exportBook(bookId, format)
    if ("error" in out) return Response.json({ error: out.error }, { status: 400 })
    return new Response(new Uint8Array(out.body), {
      headers: {
        "Content-Type": out.contentType,
        "Content-Disposition": `attachment; filename="${out.filename}"`,
        "Content-Length": String(out.body.length),
        "Cache-Control": "no-store",
      },
    })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
