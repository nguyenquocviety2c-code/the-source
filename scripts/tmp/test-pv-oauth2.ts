import { refreshAccessToken, bloggerBlogId } from "../../src/lib/blogger/oauth"

async function main() {
  const blogId = bloggerBlogId()
  const at = await refreshAccessToken()
  for (const n of [1, 2, 3]) {
    const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/pageviews?range=${n}`, {
      headers: { Authorization: `Bearer ${at}` },
      cache: "no-store",
    })
    const text = await res.text()
    console.log(`range=${n} → HTTP ${res.status}:`, text.slice(0, 400))
  }
}

main().catch((e) => { console.error(e.message); process.exit(1) })
