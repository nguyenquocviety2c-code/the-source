// Chạy ILLUSTRATOR cho bài RAGS-11 (7346a033) — bài duy nhất ở Cổng 2 chưa có ảnh.
// Lý do kẹt: budget charter 36/40 — minh hoạ series (cover + 2 section ≈ 7 lệnh gọi)
// vượt trần → best-effort drop → bài lên Cổng 2 không ảnh.
// Luồng script (KHÔNG đụng cổng duyệt — bài vẫn đứng ở pending_gate2):
//   1. Nới trần LLM charter lên 50 (đủ cho 3 ảnh + dự phòng QA retry)
//   2. illustrateArticle() — PLAN → RENDER → QA(VLM) → EMBED (đúng agent pipeline)
//   3. Copy ảnh mới sang .next/standalone/public (PM2 serve từ đó)
//   4. translateArticle() dựng lại bản VI (contentMd đổi → contentVi đã null) —
//      phiếu dịch KHÔNG trừ ngân sách charter (quy ước 17/11)
//   5. Kiểm chứng: ảnh sống ở cả repo + standalone, bản VI có cùng dòng ảnh
// Chạy: (unset DATABASE_URL; bun scripts/tmp/illustrate-rags11.ts)
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"
import { illustrateArticle } from "../../src/lib/agents/illustrator"
import { translateArticle } from "../../src/lib/agents/writer"

const REPO_IMG = path.join(process.cwd(), "public", "images", "articles")
const SA_IMG = path.join(process.cwd(), ".next", "standalone", "public", "images", "articles")
const PREFIX = "7346a033"

async function main() {
  const art = await db.article.findFirst({ where: { id: { startsWith: PREFIX } } })
  if (!art) throw new Error("Không tìm thấy bài " + PREFIX)
  console.log(`Bài: ${art.title}`)
  console.log(`tier=${art.tier} status=${art.status} slug=${art.slug}`)
  console.log(`projectId=${art.projectId}`)

  if (art.projectId) {
    const p = await db.project.findUnique({ where: { id: art.projectId } })
    if (p) {
      console.log(`charter ${p.code}: budget ${p.llmUsed}/${p.llmBudget}`)
      const want = Math.max(p.llmBudget ?? 0, (p.llmUsed ?? 0) + 14, 50)
      if (want !== p.llmBudget) {
        await db.project.update({ where: { id: p.id }, data: { llmBudget: want } })
        console.log(`→ nới llmBudget: ${p.llmBudget} → ${want}`)
      }
    }
  }

  // 1+2+3: ILLUSTRATOR (idempotent — bài chưa có dòng ảnh nên sẽ chạy thật)
  const t = await illustrateArticle(art.id)
  console.log(`🎨 illustrate: planned=${t.planned} embedded=${t.embedded} dropped=${t.dropped}${t.skipped ? ` skipped="${t.skipped}"` : ""}`)
  for (const n of t.notes) console.log(`   · ${n}`)
  if (t.skipped) throw new Error("Illustrator skip: " + t.skipped)

  // 3b: copy ảnh sang standalone + đồng bộ lại toàn bộ thư mục (phòng hụt)
  fs.mkdirSync(SA_IMG, { recursive: true })
  await new Promise<void>((res, rej) => {
    const { execSync } = require("child_process") as typeof import("child_process")
    try {
      execSync(`cp -r "${REPO_IMG}/." "${SA_IMG}/"`)
      res()
    } catch (e) {
      rej(e as Error)
    }
  })
  console.log("→ đã đồng bộ public/images/articles → .next/standalone/public/images/articles")

  // 4: dựng lại bản VI (translateArticle không trừ budget charter)
  const after = await db.article.findUnique({ where: { id: art.id } })
  if (!after) throw new Error("Bài biến mất sau illustrate")
  if (!after.contentVi || !after.titleVi) {
    console.log("→ dịch lại bản VI (ảnh mới phải xuất hiện trong bản dịch)…")
    const tr = await translateArticle({
      projectId: after.projectId ?? "",
      title: after.title,
      contentMd: after.contentMd!,
      canonicalUrl: null,
    })
    await db.article.update({
      where: { id: after.id },
      data: { contentVi: tr.contentMd, titleVi: tr.title, contentViAt: new Date() },
    })
    console.log(`✅ VI: ${tr.title}`)
  } else {
    console.log("bản VI đã có — bỏ qua dịch")
  }

  // 5: kiểm chứng
  const final = await db.article.findUnique({ where: { id: art.id } })
  const refs = [...(final?.contentMd ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
  console.log(`\nKẾT QUẢ EN: ${refs.length} dòng ảnh`)
  let aliveRepo = 0
  let aliveSa = 0
  for (const r of refs) {
    const rel = r.replace("/images/articles/", "")
    const okR = fs.existsSync(path.join(REPO_IMG, rel))
    const okS = fs.existsSync(path.join(SA_IMG, rel))
    if (okR) aliveRepo++
    if (okS) aliveSa++
    console.log(`   ${okR && okS ? "✓" : "✗"} repo=${okR} standalone=${okS} ${rel}`)
  }
  const viRefs = [...(final?.contentVi ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
  console.log(`KẾT QUẢ VI: ${viRefs.length} dòng ảnh ${viRefs.length === refs.length ? "(khớp EN ✓)" : "(LỆCH với EN ✗)"}`)
  const p2 = after.projectId ? await db.project.findUnique({ where: { id: after.projectId } }) : null
  console.log(`budget cuối: ${p2?.llmUsed}/${p2?.llmBudget}`)
  if (refs.length === 0 || aliveRepo !== refs.length || aliveSa !== refs.length) process.exit(1)
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
