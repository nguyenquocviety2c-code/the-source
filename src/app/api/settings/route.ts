// GET /api/settings — Cài đặt (BB 9.2): key (tình trạng), model embed swap-provider, trọng số rubric, style guide, lịch cron
// GET trả thêm blogger (wizard P4 live — BB 23.4) + supabase (live/refs) để UI hiển thị đúng trạng thái
// PUT — TB lưu trọng số rubric mới / style guide mới / bật-tắt PUBLISH_DRY_RUN / nhập key OpenAlex + Google API key
// (nhập key ở UI → upsertEnvVar ghi .env + .env.local — BB 3.11: key không vào DB, không vào repo)
// Nguyên tắc BB 3.11: key chỉ nằm env sandbox — API chỉ trả TÌNH TRẠNG, không trả giá trị
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { guardApi } from "@/lib/auth"
import { config } from "@/lib/config"
import { envVar, upsertEnvVar } from "@/lib/env-file"
import { bloggerBlogId, bloggerBlogUrl, googleClientId, googleClientSecret, hasOAuthClient, isConnected, liveConnectionCheck } from "@/lib/blogger/oauth"
import { loadRubric, saveRubricWeights, totalWeight } from "@/lib/rubric"
import type { SettingsResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

// Client ID là thông tin công khai (hiện trong mọi URL consent Google) — che bớt phần giữa cho gọn UI,
// đủ để TB đối chiếu với OAuth client đang mở trong Google Cloud Console (BB 3.11: không trả secret).
function maskClientId(cid: string | undefined): string | null {
  if (!cid) return null
  const short = cid.replace(/\.apps\.googleusercontent\.com$/, "")
  return short.length <= 24 ? short : `${short.slice(0, 17)}…${short.slice(-6)}`
}

const CRON_SLOTS: SettingsResponse["cron"] = [
  { phase: "INGEST", slot: "cron 05:30", timeVN: "05:30", desc: "Kéo nguồn mới 4 khối, kiểm rút hồi, cờ >6 tháng" },
  { phase: "SCOUT", slot: "cron 06:00", timeVN: "06:00", desc: "Đề xuất charter mới vào Cổng 1" },
  { phase: "RESEARCH", slot: "cron 06:30", timeVN: "06:30", desc: "Chạy dự án đã duyệt theo step machine (lượt 1/3)" },
  { phase: "RESEARCH", slot: "cron 07:30", timeVN: "07:30", desc: "Tiếp nối từ điểm dừng (lượt 2/3)" },
  { phase: "RESEARCH", slot: "cron 08:30", timeVN: "08:30", desc: "Tiếp nối từ điểm dừng (lượt 3/3)" },
  { phase: "REVIEW", slot: "cron 09:00", timeVN: "09:00", desc: "Ban biên tập chấm, đóng gói lô Gate 2" },
  { phase: "PUBLISH", slot: "cron 15:00", timeVN: "15:00", desc: "Đăng theo lịch — Blogger tự đăng NGAY khi TB duyệt Cổng 2, cả 2 chế độ xem English + Tiếng Việt (BB 29); Medium chờ token" },
  { phase: "CONSOLIDATE", slot: "cron 23:00", timeVN: "23:00", desc: "Episodic → semantic, rà nguồn cũ, gom analytics phản hồi Scout" },
]

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard
  try {
    const [rubric, styleGuide, queries, sources, nodes, edges] = await Promise.all([
      loadRubric(),
      db.styleGuide.findFirst({ orderBy: { version: "desc" } }),
      db.ingestionQuery.findMany({ orderBy: { domain: "asc" } }),
      db.source.count(),
      db.graphNode.count(),
      db.graphEdge.count(),
    ])
    const payload: SettingsResponse = {
      embed: {
        provider: config.embed.provider,
        model: config.embed.model,
        dim: config.embed.dim,
        providers: [
          { key: "local", label: "Local hash (sandbox — không cần key)", available: true },
          { key: "nim", label: "NVIDIA NIM nemotron-3.5-embed-1b (2048)", available: !!config.embed.nimKey },
        ],
      },
      keys: {
        githubPat: !!config.githubPat,
        nim: !!config.embed.nimKey,
        openalex: !!config.openalexKey,
        medium: !!config.mediumToken,
        google: !!config.googleClientId && !!config.googleRefreshToken,
        googleSecret: !!envVar("GOOGLE_CLIENT_SECRET"),
        bloggerBlog: !!envVar("BLOGGER_BLOG_ID"),
        googleApiKey: !!config.googleApiKey, // key riêng cho pageviews Blogger (OAuth bị 403 — kiểm định 02/12)
      },
      dryRun: config.publishDryRun,
      blogger: {
        blogUrl: bloggerBlogUrl(),
        blogId: bloggerBlogId(),
        hasClient: hasOAuthClient(),
        clientId: googleClientId() ?? null, // điền sẵn form Bước 5 (BB 24.4 — TB tự kiểm tra khi chẩn đoán 403)
        clientSecret: googleClientSecret() ?? null, // hiển thị dạng che ở UI, con mắt để mở
        clientIdMasked: maskClientId(envVar("GOOGLE_CLIENT_ID")),
        connected: isConnected(),
        accountEmail: envVar("GOOGLE_ACCOUNT_EMAIL") || null, // BB 24.6/24.7 — envVar (file-first) — lưu tại callback/exchange sau consent
        dryRun: config.publishDryRun,
        liveReady: isConnected() && !!bloggerBlogId() && !config.publishDryRun,
        live: await liveConnectionCheck(), // BB 24.7 — kiểm định thật: token sống + email + quyền blog (cache 60s)
      },
      supabase: {
        live: (process.env.DATABASE_URL || "").startsWith("postgresql"),
        projectRef: process.env.SUPABASE_PROJECT_REF || null,
        url: process.env.SUPABASE_URL || null,
      },
      rubric: rubric.map((r) => ({ key: r.key, title: r.title, weight: r.weight, desc: r.desc })),
      rubricTotal: totalWeight(rubric),
      styleGuide: styleGuide
        ? { version: styleGuide.version, contentMd: styleGuide.contentMd, updatedAt: styleGuide.updatedAt.toISOString() }
        : null,
      cron: CRON_SLOTS,
      ingestQueries: queries.map((q) => ({
        id: q.id,
        domain: q.domain,
        source: q.source,
        query: q.query,
        enabled: q.enabled,
        lastRunAt: q.lastRunAt?.toISOString() ?? null,
      })),
      stats: { sources, nodes, edges },
    }
    return Response.json(payload)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const body = (await req.json().catch(() => ({}))) as {
    rubricWeights?: Record<string, number>
    styleGuideMd?: string
    publishDryRun?: boolean
    openalexApiKey?: string
    googleApiKey?: string
  }
  try {
    const results: string[] = []
    // ── Nhập khoá API trực tiếp ở Cài đặt (TB yêu cầu 02/12) ──
    // key trim; bỏ qua chuỗi rỗng (không cho xoá key qua ô trống — tránh typo làm mất key)
    if (typeof body.openalexApiKey === "string" && body.openalexApiKey.trim().length > 0) {
      await upsertEnvVar("OPENALEX_API_KEY", body.openalexApiKey.trim())
      results.push("OPENALEX_API_KEY đã lưu — OpenAlex chuyển sang trạng thái sẵn sàng")
    }
    if (typeof body.googleApiKey === "string" && body.googleApiKey.trim().length > 0) {
      await upsertEnvVar("GOOGLE_API_KEY", body.googleApiKey.trim())
      results.push("GOOGLE_API_KEY đã lưu — module Lượt xem Blogger sẽ đọc được số liệu (bấm Làm mới ở màn Thống kê)")
    }
    if (body.rubricWeights) {
      const rubric = await saveRubricWeights(body.rubricWeights)
      results.push(`Rubric mới: tổng ${totalWeight(rubric)} điểm`)
    }
    if (typeof body.styleGuideMd === "string" && body.styleGuideMd.trim().length > 0) {
      const latest = await db.styleGuide.findFirst({ orderBy: { version: "desc" } })
      const version = (latest?.version ?? 0) + 1
      await db.styleGuide.create({ data: { version, contentMd: body.styleGuideMd } })
      results.push(`Style guide v${version} đã lưu`)
    }
    if (typeof body.publishDryRun === "boolean") {
      // "1"=dry-run (mặc định, BB 13.7), "0"=live — TB tắt dry-run sau khi Blogger đã sẵn sàng
      await upsertEnvVar("PUBLISH_DRY_RUN", body.publishDryRun ? "1" : "0")
      results.push(`PUBLISH_DRY_RUN=${body.publishDryRun ? "1" : "0"}`)
    }
    return Response.json({ ok: true, results })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
