// scripts/repost-blogger.ts — THÍ NGHIỆM 13/11: xóa 2 bài Blogger cũ + đặt lại lịch "planned"
// để pipeline publish ĐĂNG LẠI qua API thật (labels EN/VI + langbar chéo theo đúng adapters).
// Chạy: bun scripts/repost-blogger.ts  →  sau đó POST /api/pipeline {"phase":"publish"}
import { readFileSync } from "fs"
import { randomUUID } from "crypto"

// Nap env tu file (luôn ÙP ĐÈ: shell có thể còn DATABASE_URL=file:... cũ làm Prisma sai provider)
function loadEnvFile(p: string) {
  try {
    const raw = readFileSync(p, "utf-8")
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)\s*$/)
      if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "")
    }
  } catch {
    /* file không tồn tại — bỏ qua */
  }
}
loadEnvFile(".env")
loadEnvFile(".env.local")

const clientId = process.env.GOOGLE_CLIENT_ID
const clientSecret = process.env.GOOGLE_CLIENT_SECRET
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN
const blogId = process.env.BLOGGER_BLOG_ID
if (!clientId || !clientSecret || !refreshToken || !blogId) {
  console.error("Thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN / BLOGGER_BLOG_ID trong env")
  process.exit(1)
}

async function getAccessToken(): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  })
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string }
  if (!res.ok || !json.access_token) {
    throw new Error(`Google refresh HTTP ${res.status}: ${json.error_description || json.error || "không rõ"}`)
  }
  return json.access_token
}

async function main() {
  const at = await getAccessToken()
  console.log("Access token: OK")

  // 1) Liệt kê bài hiện có trên blog
  const listRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/`, {
    headers: { Authorization: `Bearer ${at}` },
  })
  const list = (await listRes.json().catch(() => ({}))) as {
    items?: { id: string; title: string; published?: string; url?: string }[]
  }
  if (!listRes.ok) throw new Error(`Blogger list HTTP ${listRes.status}: ${JSON.stringify(list).slice(0, 200)}`)
  console.log(`Bài hiện có trên blog: ${(list.items ?? []).length}`)
  for (const it of list.items ?? []) console.log(`  - ${it.id} | ${it.title.slice(0, 60)}`)

  // 2) Lấy 2 schedule blogger đã publish (remoteId = bài thật trên blog)
  const { db } = await import("../src/lib/db")
  const scheds = await db.publishSchedule.findMany({
    where: { platform: "blogger", status: "published", remoteId: { not: null } },
  })
  if (scheds.length === 0) {
    console.log("Không có schedule blogger đã publish — không có gì để xóa/đăng lại")
    process.exit(0)
  }
  for (const s of scheds) {
    const art = await db.article.findUnique({ where: { id: s.articleId }, select: { title: true, lang: true } })
    console.log(`Schedule ${s.id.slice(0, 8)} | ${art?.lang} | remote ${s.remoteId} | ${art?.title.slice(0, 50)}`)
  }

  // 3) XÓA bài trên Blogger (theo remoteId — chỉ đụng bài app từng đăng)
  for (const s of scheds) {
    const del = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${s.remoteId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${at}` },
    })
    console.log(`DELETE bài ${s.remoteId} → HTTP ${del.status} ${del.ok ? "(đã xóa)" : (await del.text()).slice(0, 150)}`)
  }

  // 4) Đặt lại lịch: xóa schedule cũ, tạo schedule "planned" ID MỚI
  //    (ID mới → step key mới trong pipeline → không bị idempotent skip)
  for (const s of scheds) {
    await db.publishSchedule.delete({ where: { id: s.id } })
    await db.publishSchedule.create({
      data: {
        id: randomUUID(),
        articleId: s.articleId,
        platform: "blogger",
        plannedAt: new Date(),
        status: "planned",
        note: "Đăng lại sau thí nghiệm xóa 2 bài cũ 13/11 (widget Blog vẫn no-items trên theme v5)",
      },
    })
    console.log(`Reset schedule cho bài ${s.articleId.slice(0, 8)} → planned (ID mới)`)
  }

  console.log("\nXONG. Giờ chạy: login + POST /api/pipeline {\"phase\":\"publish\"} để pipeline đăng lại cả 2 bài.")
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", (e as Error).message)
  process.exit(1)
})
