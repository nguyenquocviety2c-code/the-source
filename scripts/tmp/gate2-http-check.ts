// HTTP-check mọi dòng ảnh của 9 bài pending_gate2 qua app (port 3000)
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"

async function main() {
  const arts = await db.article.findMany({ where: { status: "pending_gate2" } })
  let miss = 0
  for (const a of arts) {
    const refs = [...(a.contentMd ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
    for (const r of refs) {
      const res = await fetch(`http://localhost:3000${r}`)
      const ok = res.ok
      if (!ok) miss++
      console.log(`${ok ? "✓ 200" : `✗ ${res.status}`} ${a.id.slice(0, 8)} ${r.split("/").slice(-2).join("/")}`)
    }
    if (refs.length === 0) console.log(`✗ KHÔNG ẢNH ${a.id.slice(0, 8)}`)
  }
  console.log(`\ntổng thiếu: ${miss}`)
  process.exit(0)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
