// Vá bản dịch VI cho 2 bài mới Cổng 2 (135 Search-o1, 136 Step-back):
// job AUTO-VI trong server bị bão 429 chết im; POST lại job thì 135 rò cụm Hán
// "充 分 启 发 式" sau 3 lượt/chunk. Script gọi TRỰC TIẾP translateArticle
// (có QA CJK + heading + tái định vị ảnh), mỗi bài tối đa 4 lượt thử
// (mỗi lượt translateArticle nội bộ đã retry 3 lần/chunk kèm phản hồi lỗi).
// Xong → ghi contentVi/titleVi/contentViAt vào DB. Chạy tuần tự chống 429.
import { db } from "../../src/lib/db"
import { translateArticle } from "../../src/lib/agents/writer"

const TARGETS = [
  { code: "IDEA-2026-11-135", id: "f83ce222-d02c-429f-ab1d-ab8245fee4a1" },
  { code: "IDEA-2026-11-136", id: "72e8e517-be3a-4812-a36c-0bd3f144a250" },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const MAX_ATTEMPTS = 4

for (const t of TARGETS) {
  console.log(`\n━━━ ${t.code} ━━━`)
  let ok = false
  let lastErr = ""
  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !ok; attempt++) {
    try {
      const art = await db.article.findUnique({ where: { id: t.id }, select: { title: true, contentMd: true, projectId: true } })
      if (!art?.contentMd) {
        console.log(`  bài không có contentMd — bỏ`)
        break
      }
      console.log(`  lượt ${attempt}/${MAX_ATTEMPTS} — dịch ${art.contentMd.length} ký tự EN…`)
      const out = await translateArticle({
        projectId: art.projectId ?? "",
        title: art.title,
        contentMd: art.contentMd,
        canonicalUrl: null,
      })
      await db.article.update({
        where: { id: t.id },
        data: { contentVi: out.contentMd, titleVi: out.title, contentViAt: new Date() },
      })
      console.log(`  ✓ XONG — ${out.title.slice(0, 70)} · ${out.contentMd.length} ký tự VI`)
      ok = true
    } catch (e) {
      lastErr = (e as Error).message.slice(0, 160)
      console.log(`  ✗ lượt ${attempt}: ${lastErr}`)
      if (attempt < MAX_ATTEMPTS) await sleep(20_000)
    }
  }
  if (!ok) console.log(`  ❌ KHÔNG DỊCH ĐƯỢC SAU ${MAX_ATTEMPTS} LƯỢT — ${lastErr}`)
  await sleep(15_000) // nhịp giữa 2 bài
}
await db.$disconnect()
console.log("\nHoàn tất.")
