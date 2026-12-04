// PUT /api/articles/[id]/settings — BB 27: TB lưu Cài đặt riêng bài ngay tại Cổng 2
// (dialog Cài đặt: khung số từ, câu hỏi bài viết trả lời, ý/vấn đề khai thác, ghi chú,
// CỜ LĨNH VỰC — tab Blogger). Pha RESEARCH viết lại bài revision sẽ đọc đúng spec
// này — "Yêu cầu sửa" giờ có ý nghĩa thật; cờ lĩnh vực được publisher dùng khi đăng.
import { NextRequest } from "next/server"
import { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { parseCategories } from "@/lib/labels"

export const dynamic = "force-dynamic"

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi()
  if (guard) return guard
  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    lengthMin?: number | null
    lengthMax?: number | null
    questions?: unknown
    angles?: unknown
    notes?: unknown
    categories?: unknown
  }
  try {
    const article = await db.article.findUnique({ where: { id } })
    if (!article) return Response.json({ error: "Không tìm thấy bài" }, { status: 404 })

    // ── Chuẩn hoá + kiểm tra đầu vào ──
    const num = (v: unknown): number | null => {
      if (v === null || v === undefined || v === "") return null
      const n = Number(v)
      if (!Number.isFinite(n)) return null
      return Math.round(n)
    }
    const lengthMin = num(body.lengthMin)
    const lengthMax = num(body.lengthMax)
    if (lengthMin !== null && (lengthMin < 300 || lengthMin > 8000)) {
      return Response.json({ error: "Số từ tối thiểu phải trong khoảng 300–8.000" }, { status: 400 })
    }
    if (lengthMax !== null && (lengthMax < 300 || lengthMax > 8000)) {
      return Response.json({ error: "Số từ tối đa phải trong khoảng 300–8.000" }, { status: 400 })
    }
    if (lengthMin !== null && lengthMax !== null && lengthMin > lengthMax) {
      return Response.json({ error: "Số từ tối thiểu không được lớn hơn tối đa" }, { status: 400 })
    }
    const strArr = (v: unknown): string[] =>
      Array.isArray(v)
        ? v
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter((x) => x.length > 0)
            .slice(0, 12)
            .map((x) => x.slice(0, 500))
        : []
    const notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : ""

    // Cờ lĩnh vực (tab Blogger) — 0–4 cờ khoá hợp lệ; bo qua flag lạ
    const categories = parseCategories(body.categories)

    const settings = {
      savedAt: new Date().toISOString(),
      lengthMin,
      lengthMax,
      questions: strArr(body.questions),
      angles: strArr(body.angles),
      notes,
      // K3 (04/12) — giữ nguyên tóm tắt kiểm định cơ khí của lần fact_check gần
      // nhất (article.settings.factcheck) khi TB lưu cài đặt — không bị ghi đè mất.
      // FIX 04/12 (rà soát sau triển khai): cast Prisma JSON — không thì tsc báo
      // "unknown không gán được cho InputJsonValue" (build đang ignoreBuildErrors
      // nên chạy được, nhưng giữ tsc sạch cho code mới).
      ...((article.settings as Record<string, unknown> | null)?.factcheck
        ? { factcheck: (article.settings as Record<string, unknown>).factcheck as Prisma.InputJsonValue }
        : {}),
    }
    await db.article.update({ where: { id }, data: { settings, categories } })
    return Response.json({
      ok: true,
      settings: {
        savedAt: settings.savedAt,
        lengthMin: lengthMin,
        lengthMax: lengthMax,
        questions: settings.questions,
        angles: settings.angles,
        notes: settings.notes,
      },
      categories,
    })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
