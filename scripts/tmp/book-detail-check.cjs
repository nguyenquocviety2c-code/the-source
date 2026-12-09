const { PrismaClient } = require("@prisma/client")
const p = new PrismaClient()

async function main() {
  const projs = await p.project.findMany({
    select: { code: true, title: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  })
  const kws = ["Tiền sử", "Step-Back", "Step Back", "DSPy", "GPTCache", "Semantic Caching", "History of RAG", "prehistory"]
  for (const kw of kws) {
    const hits = projs.filter((x) => x.title && x.title.toLowerCase().includes(kw.toLowerCase()))
    for (const h of hits) console.log(`"${kw}" → ${h.code} [${h.status}] ${h.title.slice(0, 75)} | tạo ${h.createdAt.toISOString().slice(0, 10)}`)
  }
  const active = projs.filter((x) => x.status === "active")
  console.log("\nProjects ACTIVE:", active.length, "(pipeline tự viết tiếp mỗi lượt research)")
  for (const a of active) console.log(`  ${a.code} ${a.title.slice(0, 70)}`)
  await p.$disconnect()
}
main()
