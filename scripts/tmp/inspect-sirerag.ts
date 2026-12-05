import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
async function main() {
  const a = await db.article.findFirst({
    where: { slug: { contains: "sirerag" } },
    select: { id: true, slug: true, title: true, status: true, lang: true, wordCount: true, updatedAt: true },
  })
  console.log("ARTICLE:", JSON.stringify(a))
  if (a) {
    const full = await db.article.findUnique({ where: { id: a.id }, select: { contentMd: true, contentVi: true } })
    const md = full?.contentMd ?? ""
    const vi = full?.contentVi ?? ""
    // tìm vùng chứa bảng pipe trong EN
    const idx = md.indexOf("| Method |")
    console.log("EN len:", md.length, "· VI len:", vi.length, "· '| Method |' at:", idx)
    if (idx >= 0) console.log("EN CONTEXT:\n" + JSON.stringify(md.slice(Math.max(0, idx - 300), idx + 700)))
    const idxVi = vi.indexOf("| Method |") !== -1 ? vi.indexOf("| Method |") : vi.indexOf("| Phương")
    console.log("VI table idx:", idxVi)
    if (idxVi >= 0) console.log("VI CONTEXT:\n" + JSON.stringify(vi.slice(Math.max(0, idxVi - 300), idxVi + 700)))
    // đếm số bảng pipe tổng
    const tableLinesEn = md.split("\n").filter((l) => l.trim().startsWith("|")).length
    const tableLinesVi = vi.split("\n").filter((l) => l.trim().startsWith("|")).length
    console.log("EN lines starting with pipe:", tableLinesEn, "· VI:", tableLinesVi)
  }
  await db.$disconnect()
}
main()
