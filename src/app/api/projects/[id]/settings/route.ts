// PUT /api/projects/[id]/settings — BB 27 · UI-28: TB lưu Cài đặt đề tài ngay tại Cổng 1
// (dialog Cài đặt: khung số từ, câu hỏi nghiên cứu, ý/vấn đề khai thác, ghi chú).
// Pha RESEARCH dùng đúng spec này khi triển khai đề tài: truy vấn nguồn theo câu hỏi,
// dàn ý, khung số từ, ý khai thác + ghi chú cho Writer khi viết bài MỚI.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"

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
  }
  try {
    const project = await db.project.findUnique({ where: { id } })
    if (!project) return Response.json({ error: "Không tìm thấy đề tài" }, { status: 404 })

    // ── Chuẩn hoá + kiểm tra đầu vào (giữ nguyên ràng buộc của Cổng 2) ──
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

    const settings = {
      savedAt: new Date().toISOString(),
      lengthMin,
      lengthMax,
      questions: strArr(body.questions),
      angles: strArr(body.angles),
      notes,
    }
    await db.project.update({ where: { id }, data: { settings } })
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
    })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
