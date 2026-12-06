// TEST SỐNG CÁC CREDENTIAL — in CHỈ trạng thái, không in giá trị secret.
// 1) Supabase Postgres (DATABASE_URL)  2) NVIDIA NIM (NIM_API_KEY)
// 3) OpenAlex (OPENALEX_API_KEY)       4) Google/Blogger OAuth (refresh token)
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()
const env = (k: string) => (process.env[k] ?? "").trim()
const mask = (s: string) => (s.length > 8 ? `${s.slice(0, 4)}…${s.slice(-4)} (${s.length} ký tự)` : `(ngắn)`)
let pass = 0
let fail = 0

async function check(name: string, ok: boolean, detail: string) {
  if (ok) pass++
  else fail++
  console.log(`${ok ? "OK  " : "LỖI "} ${name} — ${detail}`)
}

async function main() {
  // 1. DATABASE_URL
  try {
    const t = await db.$queryRawUnsafe<{ v: string }[]>(`SELECT version() as v`)
    await db.article.count()
    check("DATABASE_URL (Supabase Postgres)", true, t[0]?.v.split(",")[0] ?? "connected")
  } catch (e) {
    check("DATABASE_URL (Supabase Postgres)", false, String(e).slice(0, 120))
  }

  // 2. NIM embedding
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env("NIM_API_KEY")}` },
      body: JSON.stringify({ input: ["kiểm tra credential"], model: env("EMBED_MODEL") || "nvidia/nemotron-3.5-embed-1b" }),
    })
    if (res.ok) {
      const j = (await res.json()) as { data: { embedding: number[] }[] }
      check("NIM_API_KEY (NVIDIA NIM)", true, `embed OK · ${j.data?.[0]?.embedding?.length ?? "?"} chiều`)
    } else {
      const t = await res.text()
      check("NIM_API_KEY (NVIDIA NIM)", false, `HTTP ${res.status} — ${t.slice(0, 100)}`)
    }
  } catch (e) {
    check("NIM_API_KEY (NVIDIA NIM)", false, String(e).slice(0, 120))
  }

  // 3. OpenAlex
  try {
    const key = env("OPENALEX_API_KEY")
    const res = await fetch(`https://api.openalex.org/works?search=rag&per-page=1&api_key=${encodeURIComponent(key)}`)
    const j = (await res.json()) as { meta?: { count?: number }; error?: string }
    check(
      "OPENALEX_API_KEY",
      res.ok && !!j.meta,
      res.ok ? `query OK · ${j.meta?.count ?? "?"} kết quả` : `HTTP ${res.status} — ${j.error ?? ""}`.slice(0, 120),
    )
  } catch (e) {
    check("OPENALEX_API_KEY", false, String(e).slice(0, 120))
  }

  // 4. Google OAuth refresh → access (Blogger)
  try {
    const body = new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      refresh_token: env("GOOGLE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    })
    const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body })
    const j = (await res.json()) as { access_token?: string; error?: string; error_description?: string }
    if (res.ok && j.access_token) {
      // test tiếp quyền Blogger với access token mới
      const blog = await fetch(
        `https://www.googleapis.com/blogger/v3/blogs/${env("BLOGGER_BLOG_ID")}?key=${env("GOOGLE_CLIENT_ID")}`,
      )
      let blogOk = blog.status
      if (blog.status !== 200) {
        const b2 = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${env("BLOGGER_BLOG_ID")}`, {
          headers: { Authorization: `Bearer ${j.access_token}` },
        })
        blogOk = b2.status
      }
      check("GOOGLE_REFRESH_TOKEN (Blogger OAuth)", blogOk === 200, `token mới OK (${mask(j.access_token!)}) · blog HTTP ${blogOk}`)
    } else {
      check("GOOGLE_REFRESH_TOKEN (Blogger OAuth)", false, `HTTP ${res.status} — ${j.error ?? ""} ${j.error_description ?? ""}`.slice(0, 140))
    }
  } catch (e) {
    check("GOOGLE_REFRESH_TOKEN (Blogger OAuth)", false, String(e).slice(0, 120))
  }
}

main().finally(() => db.$disconnect())
