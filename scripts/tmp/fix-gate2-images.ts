// TB 03/12 — "RAPTOR vẫn chưa có ảnh": minh hoạ lại các bài pending_gate2 chưa có ảnh.
// Hoàn cảnh: 5 bài (RAPTOR, Speculative RAG, StructRAG, DRAGIN/FLARE, Listwise reranking)
// từng chạy ILLUSTRATOR trong pipeline nhưng 0 ảnh qua QA (QA chữ rác / contentFilter 400)
// → pipeline best-effort bỏ qua. Script này chạy lại đúng agent (PLAN → RENDER → QA → EMBED),
// mỗi bài tối đa N vòng (mỗi vòng plan concept MỚI — đổi prompt thì hết trượt contentFilter),
// chấm dứt sớm khi bài đã có ảnh. Ảnh nhúng xong → contentVi xoá cache để bản dịch sau
// này bao gồm ảnh (đúng cơ chế của illustrateArticle).
// Chạy: bun scripts/tmp/fix-gate2-images.ts
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"
import { illustrateArticle, IMAGE_LINE_RE } from "../../src/lib/agents/illustrator"

const IMG_PUBLIC_ROOT = path.join(process.cwd(), "public")
const ROUNDS = 5

async function main() {
  const all = await db.article.findMany({
    where: { status: "pending_gate2", lang: "en" },
    select: { id: true, slug: true, title: true, tier: true, updatedAt: true },
    orderBy: { updatedAt: "asc" },
  })
  const targets: { id: string; slug: string; title: string; tier: string }[] = []
  for (const a of all) {
    const full = await db.article.findUnique({ where: { id: a.id }, select: { contentMd: true } })
    if (full?.contentMd && !IMAGE_LINE_RE.test(full.contentMd)) {
      targets.push({ id: a.id, slug: a.slug, title: a.title, tier: a.tier ?? "quick" })
    }
  }
  // RAPTOR (bài TB điểm danh) lên đầu danh sách
  targets.sort((a, b) => Number(b.slug.includes("raptor") ?? false ? 1 : 0) - Number(a.slug.includes("raptor") ? 1 : 0))
  console.log(`Cần minh hoạ ${targets.length} bài: ${targets.map((t) => t.slug.slice(0, 40)).join(" | ")}`)

  const report: { slug: string; ok: boolean; rounds: number; note: string }[] = []
  for (const t of targets) {
    console.log(`\n━━━ ${t.title.slice(0, 70)} [${t.tier}]`)
    let ok = false
    let usedRounds = 0
    let lastNote = ""
    for (let round = 1; round <= ROUNDS && !ok; round++) {
      usedRounds = round
      try {
        const res = await illustrateArticle(t.id)
        const notes = res.notes.join(" | ").slice(0, 200)
        lastNote = notes || res.skipped || `embedded=${res.embedded}/${res.planned}`
        console.log(`  vòng ${round}: planned=${res.planned} embedded=${res.embedded} dropped=${res.dropped}${res.skipped ? ` skip=${res.skipped}` : ""}${notes ? ` · ${notes}` : ""}`)
        ok = res.embedded > 0
      } catch (e) {
        lastNote = (e as Error).message.slice(0, 200)
        console.log(`  vòng ${round} LỖI: ${lastNote}`)
      }
    }
    // kiểm chứng: dòng ảnh + file trên đĩa
    const after = await db.article.findUnique({ where: { id: t.id }, select: { contentMd: true } })
    const refs = [...(after?.contentMd ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
    let alive = 0
    for (const r of refs) if (fs.existsSync(path.join(IMG_PUBLIC_ROOT, r.replace(/^\//, "")))) alive++
    ok = alive > 0
    console.log(`  → ${ok ? "ĐÃ CÓ ẢNH" : "VẪN CHƯA CÓ"} (${alive}/${refs.length} file sống, ${usedRounds} vòng)`)
    report.push({ slug: t.slug, ok, rounds: usedRounds, note: lastNote })
  }

  console.log("\n===== TỔNG KẾT =====")
  for (const r of report) console.log(`${r.ok ? "[OK ]" : "[NO ]"} ${r.slug} (${r.rounds} vòng)`)
  const fail = report.filter((r) => !r.ok)
  if (fail.length > 0) {
    console.log("\nChi tiết bài chưa có ảnh:")
    for (const f of fail) console.log(`- ${f.slug}: ${f.note}`)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
