import { db } from "@/lib/db"
async function main() {
  const a = await db.article.findFirst({ where: { title: { contains: "Banking Labor" }, lang: "en" }, select: { contentMd: true } })
  if (!a) return console.log("not found")
  const idx = a.contentMd.search(/discussion question/i)
  console.log("=== 1200 ký tự từ heading ===")
  console.log(a.contentMd.slice(idx - 5, idx + 1200))
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
