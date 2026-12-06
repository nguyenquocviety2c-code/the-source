// KIỂM ĐỊNH CUỐI (v2) — 3 bài Cổng 2: trạng thái, chương, VI sạch Hán, cover file + HTTP
import { db } from "../../src/lib/db"
import { readFileSync, statSync } from "node:fs"

const BASE = process.env.APP_URL ?? "http://localhost:3000"

async function main() {
  const codes = ["IDEA-2026-12-13", "IDEA-2026-12-14", "IDEA-2026-11-31"]
  let allOk = true
  for (const code of codes) {
    const p = await db.project.findUnique({ where: { code }, select: { id: true, llmUsed: true } })
    const a = await db.article.findFirst({
      where: { projectId: p.id, parentArticleId: null },
      select: { id: true, status: true, wordCount: true, contentVi: true, titleVi: true, chapterId: true, slug: true, contentMd: true },
    })
    const ch = a.chapterId ? await db.chapter.findUnique({ where: { id: a.chapterId }, select: { order: true, title: true } }) : null
    const cjk = (a.contentVi ?? "").match(/[\u4e00-\u9fff]/g)?.length ?? 0
    const img = a.contentMd?.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1]
    let coverFile = "—", coverHttp = "—"
    if (img) {
      const local = "public" + img
      try {
        coverFile = `${statSync(local).size} bytes`
      } catch {
        coverFile = "THẤT BẠI đọc file"
      }
      const res = await fetch(`${BASE}${img}`)
      coverHttp = `HTTP ${res.status}`
    }
    const ok = a.status === "pending_gate2" && cjk === 0 && coverFile !== "—" && coverHttp === "HTTP 200" && !!ch
    if (!ok) allOk = false
    console.log(`${code} · ${a.status} · ${a.wordCount} từ · llm ${p.llmUsed}/40`)
    console.log(`   chương ${ch?.order ?? "?"} (${ch?.title?.slice(0, 40)}) · VI ${(a.contentVi ?? "").length} ký tự · Hán ${cjk}`)
    console.log(`   cover: ${coverFile} · ${coverHttp} · ${img ?? "—"} → ${ok ? "ĐẠT" : "LỖI"}`)
  }
  console.log(allOk ? "\nALL 3 BÀI ĐẠT — chờ TB duyệt tại Cổng 2 (quy tắc a: không tự duyệt)" : "\nCÒN LỖI — xem lại")
}

main().finally(() => db.$disconnect())
