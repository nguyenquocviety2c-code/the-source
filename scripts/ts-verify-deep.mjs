import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token',
  }),
})
const { access_token } = await tokenRes.json()
const blogId = process.env.BLOGGER_BLOG_ID
// bài deep (3 ảnh): 3d047a2e EN + b10ffc3f VI
const scheds = await db.publishSchedule.findMany({ where: { platform: 'blogger', status: 'published', remoteId: { not: null }, articleId: { in: ['3d047a2e-dc73-4804-9080-718381901d24', 'b10ffc3f-6150-426b-8005-e41ead6994c0'] } }, select: { remoteId: true, note: true } })
for (const s of scheds) {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${s.remoteId}?fields=title,content`, { headers: { Authorization: `Bearer ${access_token}` } })
  const post = await res.json()
  const c = post.content || ''
  const imgs = [...c.matchAll(/<img[^>]*src="([^"]{0,100})/g)].map(m => m[1])
  console.log(`=== ${post.title.slice(0, 60)}`)
  console.log(`  disclosure: ${/AI disclosure|Tuyên bố AI/i.test(c) ? 'CÒN ❌' : 'sạch ✓'} | caption: ${/Illustration: AI-generated|Minh ho[ạa]: AI tạo/.test(c) ? 'CÒN ❌' : 'sạch ✓'} | ${imgs.length} img`)
  for (const i of imgs) console.log(`  img: ${i}`)
}
// Blog feed: tổng số bài + trang chủ render
const listRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts?maxResults=50&fields=totalItems(items),items(title)`, { headers: { Authorization: `Bearer ${access_token}` } })
const list = await listRes.json()
console.log(`\nTổng bài trên blog: ${list.totalItems || list.items?.length}`)
await db.$disconnect()
