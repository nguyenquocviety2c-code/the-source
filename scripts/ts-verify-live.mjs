import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
// Lấy access token
const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token',
  }),
})
const { access_token } = await tokenRes.json()
const blogId = process.env.BLOGGER_BLOG_ID
const scheds = await db.publishSchedule.findMany({ where: { platform: 'blogger', status: 'published', remoteId: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 4, select: { remoteId: true, note: true } })
for (const s of scheds) {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${s.remoteId}?fields=title,content`, { headers: { Authorization: `Bearer ${access_token}` } })
  const post = await res.json()
  const c = post.content || ''
  const url = s.note?.match(/https?:\/\/\S+/)?.[0] || ''
  console.log(`=== ${url}`)
  console.log(`  captionEN: ${c.includes('Illustration: AI-generated') ? 'CÒN ❌' : 'đã sạch ✓'} | captionVI: ${/Minh ho[ạa]: AI tạo/.test(c) ? 'CÒN ❌' : 'đã sạch ✓'} | disclosure: ${/AI disclosure|Tuyên bố AI/i.test(c) ? 'CÒN ❌' : 'đã sạch ✓'}`)
  const imgs = [...c.matchAll(/<img[^>]*src="([^"]{0,90})/g)].map(m => m[1])
  for (const i of imgs) console.log(`  img: ${i}${i.includes('data:') ? ' (data URI!)' : ''}`)
}
await db.$disconnect()
