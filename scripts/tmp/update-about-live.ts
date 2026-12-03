// CẬP NHẬT TRANG "GIỚI THIỆU" LIVE TRÊN BLOGGER (TB 03/12) — Blogger API v3 pages:
//   1. Refresh access token từ GOOGLE_REFRESH_TOKEN (.env / .env.local)
//   2. GET  /blogger/v3/blogs/{blogId}/pages — tìm trang có URL /p/the-source-la-gi...
//   3. PATCH /blogger/v3/blogs/{blogId}/pages/{pageId} — đè content bằng blogger-about.html
//      (bỏ comment hướng dẫn ở đầu file), GIỮ NGUYÊN title → URL trang không đổi.
// Chạy: bun scripts/tmp/update-about-live.ts
//
// KẾT QUẢ KIỂM ĐỊNH 03/12: GET pages OK (200) nhưng PATCH/PUT pages → 403
// PERMISSION_DENIED — lỗi đã biết của Blogger API v3: endpoint GHI trang bị chặn
// cho mọi OAuth client (dùng cùng token, posts.insert vẫn chạy — pipeline đăng bài
// bình thường). Trang Giới thiệu live chỉ cập nhật được qua UI Blogger:
// TB vào Cài đặt → Giao diện Blogger → bấm "Sao chép Trang Giới thiệu" → Blogger →
// Trang → sửa trang "Giới thiệu" → chế độ HTML → dán đè → Cập nhật (URL giữ nguyên).
// Script giữ lại để tái thử khi Google mở lại endpoint.
import { readFileSync } from "fs"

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
      client_id: clientId!,
      client_secret: clientSecret!,
      refresh_token: refreshToken!,
      grant_type: "refresh_token",
    }),
  })
  if (!res.ok) throw new Error(`refresh HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const j = (await res.json()) as { access_token?: string }
  if (!j.access_token) throw new Error("refresh không trả access_token")
  return j.access_token
}

// Bỏ comment hướng dẫn ở đầu file about (dòng <!-- ... -->) — chỉ lấy phần nội dung thật
function stripLeadingComments(html: string): string {
  return html.replace(/^\s*<!--[\s\S]*?-->\s*/, "").trim()
}

async function main() {
  const token = await getAccessToken()
  console.log("Đã lấy access token")

  // 1. Danh sách pages
  const listRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/pages`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!listRes.ok) {
    console.error(`pages list HTTP ${listRes.status}: ${(await listRes.text()).slice(0, 300)}`)
    process.exit(1)
  }
  const pages = (await listRes.json()) as { items?: { id: string; title: string; url: string; published?: string }[] }
  const items = pages.items ?? []
  console.log(`Tìm thấy ${items.length} trang:`)
  for (const p of items) console.log("-", p.id, "|", p.title, "|", p.url)
  const target = items.find((p) => (p.url || "").includes("the-source-la-gi"))
  if (!target) {
    console.error("Không tìm thấy trang Giới thiệu (URL chứa 'the-source-la-gi')")
    process.exit(1)
  }
  console.log(`\nMục tiêu: ${target.title} — ${target.url}`)

  // 2. Content mới
  const newContent = stripLeadingComments(readFileSync("public/blogger-about.html", "utf-8"))
  console.log(`Content mới: ${newContent.length} ký tự`)

  // 3. PATCH — chỉ đè content, giữ title (URL không đổi)
  const patchRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/pages/${target.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "blogger#page", id: target.id, content: newContent }),
  })
  if (!patchRes.ok) {
    console.error(`pages patch HTTP ${patchRes.status}: ${(await patchRes.text()).slice(0, 300)}`)
    process.exit(1)
  }
  const updated = (await patchRes.json()) as { id?: string; url?: string; title?: string }
  console.log(`\nĐÃ CẬP NHẬT trang live: ${updated.title} — ${updated.url}`)
}

main().catch((e) => {
  console.error("LỖI:", (e as Error).message)
  process.exit(1)
})
