// Kiểm chứng: outline bản thảo hiển thị chương 1 thành 1 mục "chapter" + compile xuất liền mạch
import { manuscriptOutline, compileManuscriptFull } from "../../src/lib/book-manuscript"

const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"

async function main() {
  const outline = await manuscriptOutline(BOOK_ID)
  if (!outline) throw new Error("no book")
  console.log("== STATS ==")
  console.log(JSON.stringify(outline.stats, null, 1))
  console.log("\n== SECTIONS (ch1 + quanh đó) ==")
  for (const s of outline.sections.slice(0, 12)) {
    console.log(`${s.kind.padEnd(13)} ${s.key.padEnd(46)} "${s.label.slice(0, 52)}" ${s.wordCount}t ${s.status}`)
  }

  const compiled = await compileManuscriptFull(BOOK_ID)
  if (!compiled) throw new Error("no compile")
  const ch1 = compiled.chapters[0]
  console.log("\n== COMPILED CH1 ==")
  console.log(`title=${ch1.title} · body=${ch1.body.length} chars · articles=${ch1.articles.length} · lead="${ch1.lead}"`)
  const cites = [...ch1.body.matchAll(/\[(\d+(?:, \d+)*)\]/g)]
  console.log(`citation markers trong body: ${cites.length}`)
  const nums = new Set<number>()
  for (const c of cites) for (const n of c[1].split(",").map((x) => parseInt(x.trim(), 10))) nums.add(n)
  const missing: number[] = []
  for (let i = 1; i <= 29; i++) if (!nums.has(i)) missing.push(i)
  console.log(`số trích dẫn dùng: ${[...nums].sort((a, b) => a - b).join(", ")}`)
  console.log(`số [1]–[29] KHÔNG xuất hiện trong body: ${missing.length ? missing.join(", ") : "(không — đủ)"}`)
  console.log("\n== BACK SECTIONS ==")
  for (const b of compiled.back) console.log(`${b.key}: ${b.contentMd.length} chars — ${b.contentMd.split("\n").slice(0, 3).join(" / ").slice(0, 160)}`)
  console.log("\n== PREFACE câu References ==")
  if (compiled.front) {
    const m = compiled.front.contentMd.match(/As each chapter is edited[^.]*\./)
    console.log(m ? m[0] : "(không tìm thấy câu mới)")
  }
}

main().catch((e: unknown) => { console.error(e); process.exit(1) })
