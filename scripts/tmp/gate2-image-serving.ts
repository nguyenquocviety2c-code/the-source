// So sánh ảnh của 9 bài pending_gate2: repo public vs .next/standalone/public (nơi PM2 serve)
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"

const REPO = path.join(process.cwd(), "public", "images", "articles")
const STANDALONE = path.join(process.cwd(), ".next", "standalone", "public", "images", "articles")

async function main() {
  const arts = await db.article.findMany({ where: { status: "pending_gate2" } })
  for (const a of arts) {
    const md = a.contentMd ?? ""
    const refs = [...md.matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
    for (const r of refs) {
      const rel = r.replace("/images/articles/", "")
      const repo = path.join(REPO, rel)
      const sa = path.join(STANDALONE, rel)
      const rOk = fs.existsSync(repo) ? fs.statSync(repo).size : -1
      const sOk = fs.existsSync(sa) ? fs.statSync(sa).size : -1
      const rTime = fs.existsSync(repo) ? fs.statSync(repo).mtime.toISOString().slice(5, 16) : "MISSING"
      console.log(`${a.id.slice(0, 8)} repo=${rOk === -1 ? "MISS" : rOk}(${rTime}) standalone=${sOk === -1 ? "MISS" : sOk} | ${rel.slice(0, 70)}`)
    }
    if (refs.length === 0) console.log(`${a.id.slice(0, 8)} KHÔNG CÓ ẢNH TRONG CONTENTMD`)
  }
  // So sánh toàn bộ thư mục: cái nào có repo mà thiếu standalone
  const repoDirs = fs.readdirSync(REPO)
  const saDirs = fs.existsSync(STANDALONE) ? fs.readdirSync(STANDALONE) : []
  const missing = repoDirs.filter((d) => !saDirs.includes(d))
  console.log(`\nThư mục có ở repo nhưng THIẾU ở standalone (${missing.length}):`)
  for (const d of missing.slice(0, 20)) console.log("  -", d)
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
