// ADAPTER XUẤT BẢN (BB 3.1, 3.9, 4.5, 23.2)
//  Medium (REST chính thức, bài gốc EN) · Blogger (Google API v3, bản dịch VN + canonical trỏ Medium)
//  DRY-RUN LÀ MẶC ĐỊNH: render file vào outbox local + ghi vết — KHÔNG gọi API thật.
//  Live khi TB bật PUBLISH_DRY_RUN=0 sau khi kết nối Google OAuth qua wizard Cài đặt (BB 23.4).
// FIX rà soát 11/2026: Blogger API v3 nhận HTML — chuyển Markdown → HTML bằng marked
//  trước khi đăng (trước đây đăng markdown thô, bài live hiện ký tự # ## [n] thô).
import { db } from "../db"
import { config } from "../config"
import { DOMAIN_LABELS } from "@/lib/labels"
import { logAgentRun } from "../agents/llm"
import {
  refreshAccessToken,
  insertBloggerPost,
  hasOAuthClient,
  googleRefreshToken,
  bloggerBlogId,
} from "../blogger/oauth"
import { marked } from "marked"
import fs from "fs/promises"
import path from "path"
import { envVar } from "../env-file"

export type PublishOutcome = {
  platform: "medium" | "blogger"
  dryRun: boolean
  ok: boolean
  remoteId?: string
  canonicalUrl?: string
  renderedFile?: string
  blockedReason?: string
  detail: string
}

const OUTBOX = path.join(process.cwd(), "db", "publish_out")

// Markdown → HTML cho Blogger (API v3 nhận HTML, không nhận markdown).
// marked đồng bộ, không sanitizer cần thiết: nội dung do pipeline sinh + TB duyệt.
function mdToHtml(md: string): string {
  return marked.parse(md, { async: false, gfm: true, breaks: false })
}

// UI-ILL · BB 28 — origin public cho ảnh nhúng (/images/articles/…) khi ĐĂNG THẬT:
// Medium/Blogger cần URL tuyệt đối; trong app (reader preview) dùng tương đối là đủ.
// PUBLIC_APP_ORIGIN thiếu → trả rỗng → giữ tương đối (dry-run vẫn xem được file local).
function publicAssetOrigin(): string {
  const pinned = envVar("PUBLIC_APP_ORIGIN") || process.env.PUBLIC_APP_ORIGIN || ""
  try {
    const u = new URL(pinned)
    return u.protocol === "https:" ? u.origin : ""
  } catch {
    return ""
  }
}

// Markdown gửi Medium: ](/images/… → ](https://origin/images/…
function absolutizeMdImages(md: string): string {
  const o = publicAssetOrigin()
  return o ? md.replace(/\]\(\/images\//g, `](${o}/images/`) : md
}

// HTML gửi Blogger: src="/images/… → src="https://origin/images/…
function absolutizeHtmlImages(html: string): string {
  const o = publicAssetOrigin()
  return o ? html.replace(/src="\/images\//g, `src="${o}/images/`) : html
}

// Medium REST: POST https://api.medium.com/v1/posts (Authorization: Bearer <integration token>)
async function mediumLive(input: { title: string; contentMd: string; canonicalUrl?: string }): Promise<{ ok: boolean; remoteId?: string; detail: string }> {
  const token = config.mediumToken
  if (!token) return { ok: false, detail: "MEDIUM_TOKEN chưa cấu hình (BB 23.4)" }
  const userRes = await fetch("https://api.medium.com/v1/me", {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!userRes.ok) return { ok: false, detail: `Medium /me HTTP ${userRes.status}` }
  const userId = ((await userRes.json()) as { data?: { id?: string } }).data?.id
  if (!userId) return { ok: false, detail: "Medium không trả userId" }
  const res = await fetch(`https://api.medium.com/v1/users/${userId}/posts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: input.title,
      contentFormat: "markdown",
      content: input.contentMd,
      tags: ["machine learning", "social science", "research"],
      publish_status: "draft", // TB bấm "1 click UI/bài" để bật paywall Member (BB 10)
    }),
  })
  if (!res.ok) return { ok: false, detail: `Medium posts HTTP ${res.status}: ${(await res.text()).slice(0, 200)}` }
  const json = (await res.json()) as { data?: { id?: string; url?: string } }
  return { ok: true, remoteId: json.data?.id, detail: `Đã đăng Medium: ${json.data?.url ?? json.data?.id}` }
}

// Blogger API v3: POST .../blogs/{blogId}/posts/ (OAuth refresh → access token) — dùng module blogger/oauth (wizard Cài đặt nạp token)
async function bloggerLive(input: {
  title: string
  html: string
  canonicalUrl?: string
  labels?: string[]
}): Promise<{ ok: boolean; remoteId?: string; detail: string }> {
  if (!hasOAuthClient() || !googleRefreshToken() || !bloggerBlogId()) {
    return { ok: false, detail: "Chưa kết nối Google/Blogger — mở Cài đặt → Xuất bản Blogger (BB 23.4)" }
  }
  try {
    const accessToken = await refreshAccessToken()
    const post = await insertBloggerPost({
      accessToken,
      blogId: bloggerBlogId()!,
      title: input.title,
      html: input.html + (input.canonicalUrl ? `\n<link rel="canonical" href="${input.canonicalUrl}"/>` : ""), // C1 (17.3): Blogger API không có trường canonical hạng nhất
      labels: input.labels,
    })
    return { ok: true, remoteId: post.id, detail: `Đã đăng Blogger: ${post.url ?? post.id}` }
  } catch (e) {
    return { ok: false, detail: `Blogger lỗi: ${(e as Error).message.slice(0, 200)}` }
  }
}

export async function publishToMedium(articleId: string): Promise<PublishOutcome> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article) throw new Error("Không tìm thấy bài")
  const platform: "medium" = "medium"
  const dryRun = config.publishDryRun
  if (dryRun) {
    const file = path.join(OUTBOX, `${article.slug}-medium.md`)
    await fs.mkdir(OUTBOX, { recursive: true })
    await fs.writeFile(file, `<!-- DRY-RUN The Source → Medium (EN) -->\n\n${article.contentMd}`, "utf-8")
    await logAgentRun({
      agentRole: "publisher",
      action: "publish_medium_dry_run",
      projectId: article.projectId,
      resultSummary: `Dry-run render ${path.basename(file)} — ${article.title}`,
    })
    return { platform, dryRun: true, ok: true, renderedFile: file, detail: "DRY-RUN: đã render file into outbox, không gọi API Medium" }
  }
  const r = await mediumLive({ title: article.title, contentMd: absolutizeMdImages(article.contentMd ?? "") })
  await logAgentRun({
    agentRole: "publisher",
    action: "publish_medium_live",
    projectId: article.projectId,
    resultSummary: r.detail,
  })
  return { platform, dryRun: false, ok: r.ok, remoteId: r.remoteId, detail: r.detail }
}

export async function publishToBlogger(articleId: string): Promise<PublishOutcome> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: { parentArticle: true, project: true },
  })
  if (!article) throw new Error("Không tìm thấy bài")
  const platform: "blogger" = "blogger"
  const dryRun = config.publishDryRun
  // Blogger đăng BẢN DỊCH VN — bắt buộc có bài cha EN (BB 10)
  if (article.lang !== "vi" || !article.parentArticleId) {
    return { platform, dryRun, ok: false, blockedReason: "missing_translation", detail: "Blogger cần bản dịch VN (con của bài EN) — chưa có" }
  }
  const mediumCanonical =
    article.parentArticle?.slug
      ? `https://medium.com/@the-source/${article.parentArticle.slug}` // canonical lấy từ bài cha (17.1 A3)
      : null
  if (dryRun) {
    const file = path.join(OUTBOX, `${article.slug}-blogger.html`)
    await fs.mkdir(OUTBOX, { recursive: true })
    await fs.writeFile(
      file,
      `<!-- DRY-RUN The Source → Blogger (VN, canonical → Medium) -->\n<link rel="canonical" href="${mediumCanonical ?? "#"}"/>\n\n${article.contentMd}`,
      "utf-8",
    )
    await logAgentRun({
      agentRole: "publisher",
      action: "publish_blogger_dry_run",
      projectId: article.projectId,
      resultSummary: `Dry-run render ${path.basename(file)} — ${article.title}`,
    })
    return { platform, dryRun: true, ok: true, canonicalUrl: mediumCanonical ?? undefined, renderedFile: file, detail: "DRY-RUN: đã render file into outbox, không gọi API Blogger" }
  }
  // Nhãn bài theo domain dự án + thương hiệu (Blogger labels)
  const domainLabel = article.project?.domain ? DOMAIN_LABELS[article.project.domain] : undefined
  const labels = ["The Source", "Machine Learning × Xã hội", ...(domainLabel ? [domainLabel] : [])]
  const html = absolutizeHtmlImages(mdToHtml(article.contentMd ?? ""))
  const r = await bloggerLive({ title: article.title, html, canonicalUrl: mediumCanonical ?? undefined, labels })
  await logAgentRun({
    agentRole: "publisher",
    action: "publish_blogger_live",
    projectId: article.projectId,
    resultSummary: r.detail,
  })
  return { platform, dryRun: false, ok: r.ok, remoteId: r.remoteId, canonicalUrl: mediumCanonical ?? undefined, detail: r.detail }
}

export async function isLiveReady(): Promise<{ medium: boolean; blogger: boolean }> {
  return {
    medium: !!config.mediumToken && !config.publishDryRun,
    blogger: hasOAuthClient() && !!googleRefreshToken() && !!bloggerBlogId() && !config.publishDryRun,
  }
}
