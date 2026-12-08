// GÁN CHƯƠNG SÁCH cho 3 bài Cổng 2 mới (12-13→ch3, 12-14→ch5, 11-31→ch5) — qua API
// app đúng nút TB bấm (quy ước RAGS-07→ch5 / RAGS-11→ch3 gán sẵn khi chờ Cổng 2).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/assign-chapters-1314-31.ts)
import { db } from "../../src/lib/db"

const BASE = process.env.APP_URL ?? "http://localhost:3000"
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35" // Bản đồ các hệ thống RAG hiện đại

const ASSIGN: { code: string; articleId: string; chapterId: string; chapter: string }[] = [
  { code: "IDEA-2026-12-13", articleId: "46fad6a0-761e-4f20-b34f-a82df5005ba8", chapterId: "cfbc638f-4c75-4655-ac7c-aaf5c4bce555", chapter: "ch3 Đơn vị retrieval & nhúng ngữ cảnh" },
  { code: "IDEA-2026-12-14", articleId: "3a325954-9aa1-4e9b-9f45-363c22e71d9d", chapterId: "996c7448-a809-4365-b4aa-c0bce340a06a", chapter: "ch5 Tự phản tư & sửa lỗi retrieval" },
  { code: "IDEA-2026-11-31", articleId: "c79f2517-70e3-4e38-b8d1-fe84aba8f97b", chapterId: "996c7448-a809-4365-b4aa-c0bce340a06a", chapter: "ch5 Tự phản tư & sửa lỗi retrieval" },
]

async function main() {
  // login → cookie
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: process.env.APP_PASSWORD ?? process.env.TB_PASSWORD ?? "" }),
  })
  const cookie = (login.headers.getSetCookie?.() ?? []).join("; ") || (login.headers.get("cookie") ?? "")
  console.log(`login: ${login.status} · cookie: ${cookie ? "OK" : "KHÔNG"}`)
  if (!cookie) process.exit(1)

  for (const t of ASSIGN) {
    const res = await fetch(`${BASE}/api/books/${BOOK}/chapters/${t.chapterId}/articles`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ articleId: t.articleId }),
    })
    const text = (await res.text()).slice(0, 120)
    console.log(`${t.code} → ${t.chapter}: ${res.status} ${text}`)
  }

  // kiểm lại
  for (const t of ASSIGN) {
    const a = await db.article.findUnique({ where: { id: t.articleId }, select: { chapterId: true, chapterOrder: true, status: true } })
    const ch = await db.chapter.findUnique({ where: { id: a.chapterId ?? "" }, select: { order: true } })
    console.log(`KIỂM: ${t.code} · bài ${a.status} · chương ${ch?.order ?? "?"} · thứ tự ${a.chapterOrder}`)
  }
}

main().finally(() => db.$disconnect())
