// GET /api/enrich — BB 33 · UI-ENRICH-PROGRESS: danh sách lượt "Nghiên cứu bổ
// sung" đang chạy phía máy chủ. Thanh tiến độ nền gọi 1 lần khi tải app để bám
// lại lượt chạy (tải lại trang / đổi thiết bị vẫn thấy tiến độ) — poll chi tiết
// tiếp theo vẫn dùng GET /api/articles/[id]/enrich?jobId=… cho từng bài.
import { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { listRunningEnrichJobs } from "@/lib/agents/enricher"
import type { EnrichRunningResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET(_req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const jobs = await listRunningEnrichJobs()
    const payload: EnrichRunningResponse = { jobs }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
