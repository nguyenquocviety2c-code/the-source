// GET /api/blogger/analytics — module "Lượt xem Blogger" (TB yêu cầu 02/12)
// Số liệu lượt xem khách của blog từ Blogger API v3:
//   GET /blogs/{blogId}                → meta blog (tên, số bài, cập nhật cuối)   [OAuth refresh token]
//   GET /blogs/{blogId}/pageviews      → tổng lượt xem allTime | 30d | 7d         [API KEY — Google đã
//                                        siết endpoint này: token OAuth bị 403 PERMISSION_DENIED,
//                                        chỉ chấp nhận key (đã kiểm định 02/12 bằng key giả →
//                                        lỗi đổi thành "API key not valid")]
//   GET /blogs/{blogId}/posts?...      → 20 bài mới nhất (ánh xạ bài Thư viện)    [OAuth refresh token]
// range pageViews: Google chuyển sang enum số google.blogger.v3...TimeRange — các tên chuỗi
// cũ ("allTime"/"30d"/"7d") bị 400. Mọi giá trị số hợp lệ (1/2/3) đều được gọi, KHÔNG cần
// biết chính xác số nào là khung nào: set có nhiều bucket theo ngày nhất được chọn làm
// series ngày (7d/30d lọc theo cửa sổ thời gian), tổng allTime = max tổng các set (chống
// đếm trùng và chống bucket theo tháng lọt vào biểu đồ ngày).
// Module chỉ ĐỌC — không ghi DB. Cache RAM 10 phút; ?force=1 bỏ cache.
import type { NextRequest } from "next/server"
import { guardApi } from "@/lib/auth"
import { bloggerBlogId, googleRefreshToken, isConnected, refreshAccessToken } from "@/lib/blogger/oauth"
import { db } from "@/lib/db"
import { envVar } from "@/lib/env-file"
import type { BloggerAnalyticsPost, BloggerAnalyticsResponse, BloggerAnalyticsSeriesPoint } from "@/lib/types"

export const dynamic = "force-dynamic"

const CACHE_TTL_MS = 10 * 60_000
const BASE = "https://www.googleapis.com/blogger/v3"
const PV_RANGES_NUMERIC = [1, 2, 3] // enum TimeRange mới của Google
const PV_RANGES_LEGACY = ["allTime", "30d", "7d"] // tên chuỗi cũ — giữ làm phương án dự phòng

// ── Cache RAM theo vân refresh token (consent mới → tự vô hiệu) ──────────
let cache: { rtKey: string; at: number; data: BloggerAnalyticsResponse } | null = null

type Bucket = { date: string | null; count: number }

// Blogger trả counts[] qua nhiều hình dạng qua các năm — parse phòng thủ:
// { blog_pageviews: { counts: [{ timeRange, count }] } } | { totals: [...] } | counts[] ở gốc
function extractBuckets(json: unknown): Bucket[] {
  if (!json || typeof json !== "object") return []
  const root = json as Record<string, unknown>
  const candidates: unknown[] = [root.blog_pageviews, root.totals, root]
  for (const c of candidates) {
    if (!c || typeof c !== "object") continue
    const counts = (c as { counts?: unknown }).counts
    if (!Array.isArray(counts)) continue
    return counts
      .map((b): Bucket => {
        const bb = (b ?? {}) as { count?: unknown; timeRange?: unknown }
        const count = typeof bb.count === "number" ? bb.count : Number(bb.count ?? 0) || 0
        const tr = typeof bb.timeRange === "string" ? bb.timeRange : null
        let date: string | null = null
        if (tr) {
          const d = new Date(tr)
          if (!Number.isNaN(d.getTime())) date = d.toISOString().slice(0, 10)
        }
        return { date, count }
      })
      .filter((b) => Number.isFinite(b.count))
  }
  return []
}

const sumBuckets = (buckets: Bucket[]): number => buckets.reduce((s, b) => s + b.count, 0)

const toSeries = (buckets: Bucket[]): BloggerAnalyticsSeriesPoint[] =>
  buckets
    .filter((b): b is { date: string; count: number } => !!b.date)
    .map((b) => ({ date: b.date, count: b.count }))
    .sort((a, b) => a.date.localeCompare(b.date))

// "Hôm nay"/"hôm qua" theo múi giờ VN có thể lệch 1 ngày so với UTC — gộp cả hai
function dayKey(d: Date, tz: string): string {
  return d.toLocaleDateString("sv-SE", { timeZone: tz }) // sv-SE = YYYY-MM-DD
}

function sumOnKeys(buckets: Bucket[], keys: Set<string>): number {
  return buckets.filter((b) => b.date && keys.has(b.date)).reduce((s, b) => s + b.count, 0)
}

function withinDays(b: Bucket, days: number): boolean {
  if (!b.date) return false
  const t = new Date(`${b.date}T00:00:00Z`).getTime()
  return t >= Date.now() - days * 86_400_000 && t <= Date.now() + 86_400_000
}

// Gọi Google API — token null = chỉ dùng key trong query; lỗi ném message gọn
async function gapi(path: string, accessToken: string | null): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    cache: "no-store",
  })
  const text = await res.text()
  let json: unknown = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    // phản hồi không phải JSON — để nhánh !ok xử lý
  }
  if (!res.ok) {
    const msg = (json as { error?: { message?: string } }).error?.message ?? text.slice(0, 160)
    throw new Error(`HTTP ${res.status}: ${msg}`)
  }
  return json
}

type BlogMetaRaw = { name?: string; url?: string; posts?: { totalItems?: number }; updated?: string }
type PostRaw = { id?: string; title?: string; url?: string; published?: string; labels?: string[] }

const API_KEY_STEPS =
  "Chèn GOOGLE_API_KEY vào .env để module đọc được lượt xem: (1) Google Cloud Console → APIs & Services → Credentials → \"Create credentials\" → API key; (2) Blogger API đã bật trong project đó (bên OAuth client đang dùng đã bật sẵn); (3) thêm dòng GOOGLE_API_KEY=<key> vào file .env; (4) bấm \"Làm mới\"."

export async function GET(req: NextRequest) {
  const guard = await guardApi()
  if (guard) return guard
  const blogId = bloggerBlogId()
  const connected = isConnected() && !!blogId
  const force = req.nextUrl.searchParams.get("force") === "1"
  const rtKey = (googleRefreshToken() ?? "").slice(-12)
  const apiKey = envVar("GOOGLE_API_KEY")

  const emptyPayload: BloggerAnalyticsResponse = {
    connected,
    needsApiKey: false,
    blogId: blogId ?? null,
    blog: null,
    totals: { allTime: 0, last30d: 0, last7d: 0, today: 0, yesterday: 0 },
    series30d: [],
    series7d: [],
    posts: [],
    fetchedAt: new Date().toISOString(),
    cached: false,
    error: connected
      ? null
      : "Chưa kết nối Google Blogger — mở Cài đặt, bấm \"Kết nối Google\" và chọn blog để bắt đầu.",
  }
  if (!connected) return Response.json(emptyPayload)

  // Trả cache (trừ khi force) — fetchedAt giữ nguyên để UI hiện tuổi dữ liệu
  if (!force && cache && cache.rtKey === rtKey && Date.now() - cache.at < CACHE_TTL_MS) {
    return Response.json({ ...cache.data, cached: true })
  }

  const data: BloggerAnalyticsResponse = {
    connected: true,
    needsApiKey: false,
    blogId: blogId ?? null,
    blog: null,
    totals: { allTime: 0, last30d: 0, last7d: 0, today: 0, yesterday: 0 },
    series30d: [],
    series7d: [],
    posts: [],
    fetchedAt: new Date().toISOString(),
    cached: false,
    error: null,
  }

  try {
    const accessToken = await refreshAccessToken()

    // ── Meta blog + danh sách bài mới (OAuth) — chạy song song ──────────
    const errs: string[] = []
    const safe = async (label: string, fn: () => Promise<unknown>): Promise<unknown> => {
      try {
        return await fn()
      } catch (e) {
        errs.push(`${label}: ${(e as Error).message}`)
        return null
      }
    }
    const [blogMeta, postsRaw] = await Promise.all([
      safe("Blog", () => gapi(`/blogs/${blogId}?fields=id,name,url,posts.totalItems,updated`, accessToken)),
      safe("Bài mới", () =>
        gapi(
          `/blogs/${blogId}/posts?maxResults=20&orderBy=published&status=live&fields=items(id,title,url,published,labels),kind`,
          accessToken,
        ),
      ),
    ])

    // ── Pageviews (API KEY) — thiếu key → báo hướng dẫn, còn lại vẫn chạy ─
    const fetchPv = async (): Promise<unknown[]> => {
      const keyQ = `&key=${encodeURIComponent(apiKey!)}`
      const results: unknown[] = []
      let legacy = false
      for (const n of PV_RANGES_NUMERIC) {
        try {
          results.push(await gapi(`/blogs/${blogId}/pageviews?range=${n}${keyQ}`, null))
        } catch (e) {
          const msg = (e as Error).message
          if (/HTTP 400/.test(msg)) legacy = true // Google có thể đổi lại enum tên chuỗi
        }
      }
      if (results.length === 0 && legacy) {
        for (const s of PV_RANGES_LEGACY) {
          try {
            results.push(await gapi(`/blogs/${blogId}/pageviews?range=${s}${keyQ}`, null))
          } catch {
            // bỏ qua — mọi range cùng chết sẽ được báo ở errs phía dưới
          }
        }
      }
      if (results.length === 0) {
        throw new Error("Pageviews: mọi kiểu range đều bị từ chối — GOOGLE_API_KEY có thể hết hiệu lực hoặc Blogger API chưa bật cho project của key")
      }
      return results
    }

    let pvSets: unknown[] | null = null
    if (apiKey) {
      try {
        pvSets = (await safe("Pageviews", fetchPv)) as unknown[] | null
      } catch {
        pvSets = null
      }
    } else {
      data.needsApiKey = true
    }

    // ── Meta blog ───────────────────────────────────────────────────────
    const meta = (blogMeta ?? {}) as BlogMetaRaw
    data.blog = {
      name: meta.name ?? "Blogger",
      url: meta.url ?? "https://thesource-x.blogspot.com/",
      postsCount: typeof meta.posts?.totalItems === "number" ? meta.posts.totalItems : null,
      updatedAt: typeof meta.updated === "string" ? meta.updated : null,
    }

    // ── Pageviews — phân loại set theo độ phủ thời gian ─────────────────
    if (pvSets && pvSets.length > 0) {
      const sets = pvSets.map((s) => extractBuckets(s))
      // Tổng allTime = max tổng từng set (chống đếm trùng giữa các set)
      const setTotals = sets.map(sumBuckets)
      data.totals.allTime = setTotals.length > 0 ? Math.max(...setTotals) : 0
      // Series ngày: chọn set có NHIỀU bucket có ngày nhất (set 7d/30d trả theo ngày;
      // set allTime có thể trả theo tháng → chỉ dùng cho tổng, không vào biểu đồ)
      const datedSets = sets.map((bs) => bs.filter((b) => b.date))
      const dailySet = datedSets.reduce<Bucket[]>((a, b) => (b.length > a.length ? b : a), [])
      const b7 = dailySet.filter((b) => withinDays(b, 7)).sort((a, b) => a.date!.localeCompare(b.date!))
      const b30 = dailySet.filter((b) => withinDays(b, 30)).sort((a, b) => a.date!.localeCompare(b.date!))
      data.totals.last7d = sumBuckets(b7)
      data.totals.last30d = sumBuckets(b30)
      const now = new Date()
      const todayKeys = new Set([now.toISOString().slice(0, 10), dayKey(now, "Asia/Ho_Chi_Minh")])
      const yd = new Date(Date.now() - 86_400_000)
      const yesterdayKeys = new Set([yd.toISOString().slice(0, 10), dayKey(yd, "Asia/Ho_Chi_Minh")])
      data.totals.today = sumOnKeys(b7, todayKeys)
      data.totals.yesterday = sumOnKeys(b7, yesterdayKeys)
      data.series7d = toSeries(b7)
      data.series30d = toSeries(b30)
    }

    // ── 20 bài mới nhất + ánh xạ bài Thư viện qua PublishSchedule ───────
    const items = (((postsRaw ?? {}) as { items?: PostRaw[] }).items ?? []).filter((p) => p.id && p.url)
    if (items.length > 0) {
      const orConds: Array<{ remoteId: { in: string[] } } | { canonicalUrl: { in: string[] } }> = []
      const remoteIds = items.map((p) => p.id!).filter(Boolean)
      const urls = items.map((p) => p.url!).filter(Boolean)
      if (remoteIds.length) orConds.push({ remoteId: { in: remoteIds } })
      if (urls.length) orConds.push({ canonicalUrl: { in: urls } })
      const schedules = await db.publishSchedule.findMany({
        where: { platform: "blogger", OR: orConds },
        include: { article: { select: { slug: true } } },
        take: 200,
      })
      const byRemote = new Map<string, string>()
      const byUrl = new Map<string, string>()
      for (const s of schedules) {
        if (!s.article?.slug) continue
        if (s.remoteId && !byRemote.has(s.remoteId)) byRemote.set(s.remoteId, s.article.slug)
        if (s.canonicalUrl && !byUrl.has(s.canonicalUrl)) byUrl.set(s.canonicalUrl, s.article.slug)
      }
      data.posts = items.map(
        (p): BloggerAnalyticsPost => ({
          id: p.id!,
          title: p.title ?? "(không tiêu đề)",
          url: p.url!,
          published: p.published ?? "",
          labels: Array.isArray(p.labels) ? p.labels.slice(0, 6) : [],
          localSlug: byRemote.get(p.id!) ?? (p.url ? byUrl.get(p.url) : undefined) ?? null,
        }),
      )
    }

    if (errs.length > 0) data.error = errs.join(" · ")

    cache = { rtKey, at: Date.now(), data }
    return Response.json(data)
  } catch (e) {
    // refresh token chết / mạng lỗi — KHÔNG cache payload lỗi để retry được ngay
    data.error = `Lỗi kết nối Google: ${(e as Error).message}`
    return Response.json(data)
  }
}
