// GET /api/platforms — danh sách nguồn thông tin (research feeds) + nền tảng đăng bài + hạ tầng dữ liệu.
// Feeder cho ô "Nguồn thông tin" & "Nền tảng đăng bài" & "Hạ tầng dữ liệu" trên Bảng điều khiển.
import { guardApi } from "@/lib/auth"
import { config } from "@/lib/config"
import { bloggerBlogId, bloggerBlogUrl, hasOAuthClient, isConnected } from "@/lib/blogger/oauth"
import { db } from "@/lib/db"
import { pgvectorReady } from "@/lib/graph"
import type { PlatformsResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await guardApi()
  if (guard) return guard

  let sourcesTotal = 0
  let articlesPublished = 0
  let nodesTotal = 0
  let edgesTotal = 0
  let communitiesTotal = 0
  let dbOnline = true
  try {
    const [st, ap, nd, ed, cm] = await Promise.all([
      db.source.count(),
      db.article.count({ where: { status: "published" } }),
      db.graphNode.count(),
      db.graphEdge.count(),
      db.graphCommunity.count(),
    ])
    sourcesTotal = st
    articlesPublished = ap
    nodesTotal = nd
    edgesTotal = ed
    communitiesTotal = cm
  } catch {
    dbOnline = false // kho chưa sẵn sàng → vẫn trả danh sách, số liệu 0
  }

  const bloggerConnected = isConnected()
  const r2Url = process.env.R2_PUBLIC_URL
  const embedViaNim = config.embed.provider === "nim" && !!config.embed.nimKey
  const pgvectorOn = await pgvectorReady().catch(() => false)

  const payload: PlatformsResponse = {
    sources: [
      {
        id: "openalex",
        name: "OpenAlex",
        kind: "API học thuật",
        detail: "Xương sống metadata + trích dẫn toàn lĩnh vực — premium key đã cấp",
        status: config.openalexKey ? "active" : "no-key",
        metric: sourcesTotal ? `${sourcesTotal.toLocaleString("vi-VN")} nguồn đã thu` : undefined,
      },
      {
        id: "crossref",
        name: "Crossref",
        kind: "API kiểm định",
        detail: "Kiểm tra DOI sống & trạng thái rút hồi (retraction) mỗi đêm",
        status: "active",
      },
      {
        id: "s2",
        name: "Semantic Scholar",
        kind: "API học thuật",
        detail: "Mạnh CS/ML & khoa học xã hội — truy vấn dự phòng cho formal/social/applied",
        status: "active",
      },
      {
        id: "eupmc",
        name: "Europe PMC",
        kind: "API sinh y",
        detail: "Xương sống Khoa học sự sống — journal + preprint bioRxiv/medRxiv",
        status: "active",
      },
      {
        id: "arxiv",
        name: "arXiv",
        kind: "Preprint server",
        detail: "Preprint ML/vật lý/khoa học ứng dụng — lớp dự phòng cuối",
        status: "active",
      },
      {
        id: "hf",
        name: "Hugging Face Papers",
        kind: "ML trending",
        detail: "Paper ML nổi bật mỗi ngày do cộng đồng HF bình chọn — cập nhật nhanh nhất cho niche ML",
        status: "active",
      },
      {
        id: "internal",
        name: "Kho nội bộ (GraphRAG)",
        kind: "Postgres + pgvector",
        detail: "Nguồn, đồ thị tri thức, cộng đồng Leiden — toàn bộ state của The Source",
        status: dbOnline ? "active" : "not-connected",
        metric: dbOnline
          ? `${sourcesTotal.toLocaleString("vi-VN")} nguồn · ${nodesTotal.toLocaleString("vi-VN")} node · ${edgesTotal.toLocaleString("vi-VN")} cạnh · ${communitiesTotal} cộng đồng`
          : undefined,
      },
    ],
    publish: [
      {
        id: "blogger",
        name: "Blogger",
        detail: "Đăng bài tự động qua Blogger API v3 sau khi TB duyệt Cổng 2",
        url: bloggerBlogUrl(),
        status: bloggerConnected ? "connected" : hasOAuthClient() ? "pending" : "not-connected",
        dryRun: config.publishDryRun,
        metric: bloggerConnected
          ? config.publishDryRun
            ? "Dry-run — chưa đăng thật"
            : bloggerBlogId()
              ? "Live — đăng thật"
              : "Chưa chọn blog"
          : undefined,
      },
      {
        id: "medium",
        name: "Medium",
        detail: "Phase 2 — pipeline lên kế hoạch bài, chưa kết nối API",
        status: config.mediumToken ? "connected" : "planned",
      },
      {
        id: "r2",
        name: "Cloudflare R2",
        detail: "CDN media — ảnh minh hoạ bài viết",
        url: r2Url || undefined,
        status: r2Url ? "active" : "planned",
      },
    ],
    databases: [
      {
        id: "supabase",
        name: "Supabase Postgres 17",
        kind: "Kho chính (OLTP)",
        detail: "Toàn bộ state: nguồn, đồ thị tri thức, bài viết, step machine (20 bảng, RLS)",
        url: process.env.SUPABASE_URL,
        status: dbOnline ? "active" : "not-connected",
        metric: dbOnline
          ? `${sourcesTotal.toLocaleString("vi-VN")} nguồn · ${articlesPublished} bài đã đăng · ap-south-1`
          : undefined,
      },
      {
        id: "r2store",
        name: "Cloudflare R2",
        kind: "Object storage",
        detail: "Lưu blob media (ảnh minh hoạ) — metadata nằm trong bảng MediaAsset",
        url: r2Url || undefined,
        status: r2Url ? "active" : "planned",
      },
      {
        id: "pgvector",
        name: "pgvector + HNSW",
        kind: "Chỉ mục vector trong Postgres",
        detail: pgvectorOn
          ? "ANN cosine ngay trong DB — vectorTopK đi đường HNSW, không còn quét O(N)"
          : "Chưa bật — chạy scripts/pgvector-upgrade.ts để thêm cột vec + chỉ mục HNSW",
        status: pgvectorOn ? "active" : "planned",
        metric: pgvectorOn ? `${nodesTotal.toLocaleString("vi-VN")} node có thể tra ANN` : undefined,
      },
      {
        id: "nim",
        name: embedViaNim ? "NVIDIA NIM" : "NVIDIA NIM (chưa bật)",
        kind: "Embed engine",
        detail: embedViaNim
          ? `${config.embed.model} · ${config.embed.dim} chiều — swap-provider đang chạy NIM`
          : "Chưa có NIM_API_KEY — đang chạy local-hash 512 chiều; thêm key vào env để đổi lõi embed",
        status: embedViaNim ? "active" : "no-key",
        metric: embedViaNim ? `${config.embed.model}` : "local-hash-v1 · 512 chiều",
      },
    ],
  }
  return Response.json(payload)
}
