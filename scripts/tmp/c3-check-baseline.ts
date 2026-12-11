// ĐỢT 2 — Kiểm tra nền (read-only): References [1]-[54], chương 3, appendix hiện trạng
import { PrismaClient } from "@prisma/client"
const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0"

async function main() {
  // 1) tiêu đề chương 3 + thứ tự
  const chapter = await db.chapter.findUnique({ where: { id: CH3 }, select: { id: true, title: true, order: true } })
  console.log("CH3:", JSON.stringify(chapter))

  // 2) body chương 3 hiện tại
  const body = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } } })
  console.log("body:ch3 từ:", (body?.contentMd || "").trim() ? (body.contentMd.trim().match(/\S+/g) || []).length : 0)

  // 3) References: liệt kê từng mục [n] theo khối chương
  const refs = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "references" } } })
  const rmd = refs?.contentMd || ""
  console.log("\n=== REFERENCES — headings ===")
  for (const ln of rmd.split("\n")) if (/^#+\s/.test(ln)) console.log(" ", ln)
  console.log("\n=== REFERENCES — các mục [n] (rút gọn 90 ký tự) ===")
  const entries = rmd.split("\n").filter((l) => /^\[\d+\]/.test(l.trim()))
  console.log("tổng mục:", entries.length)
  for (const e of entries) console.log(" ", e.trim().slice(0, 90))

  // 4) Appendix: các khối chương đã có
  const appx = await db.bookSection.findUnique({ where: { bookId_key: { bookId: BOOK, key: "appendix" } } })
  const amd = appx?.contentMd || ""
  console.log("\n=== APPENDIX — headings ===")
  for (const ln of amd.split("\n")) if (/^#{2,3}\s/.test(ln)) console.log(" ", ln.slice(0, 80))
  console.log("\nappendix tổng từ:", (amd.match(/\S+/g) || []).length)

  // 5) đối chiếu 14 nguồn tái dùng theo key-map
  const REUSED = {
    "simple-effective": 3, communitykg: 5, "enterprise-kg": 8, "domain-specific-tf": 17,
    tagrag: 10, "tog-2": 12, "mkg-rag": 15, mmrag: 18, cobbleai: 22, "temporal-causal": 28,
    "beyond-leaderboard": 29, hybridrag: 43, "iot-compliance": 44, pseudoact: 49,
  }
  const KEY_PAT = {
    "simple-effective": /Simple [Ii]s Effective/i, communitykg: /CommunityKG/i, "enterprise-kg": /enterprise knowledge graphs/i,
    "domain-specific-tf": /Tensor Factorization/i, tagrag: /TagRAG/i, "tog-2": /Think-on-Graph 2/i, "mkg-rag": /mKG-RAG/i,
    mmrag: /mmRAG/i, cobbleai: /CobbleAI/i, "temporal-causal": /Temporal-Causal/i, "beyond-leaderboard": /Beyond the Leaderboard/i,
    hybridrag: /HybridRAG/i, "iot-compliance": /IoT Device Security/i, pseudoact: /PseudoAct/i,
  }
  console.log("\n=== ĐỐI CHIẾU SỐ TÁI DÙNG ===")
  for (const [k, n] of Object.entries(REUSED)) {
    const line = entries.find((e) => e.trim().startsWith(`[${n}]`))
    const ok = line && KEY_PAT[k].test(line)
    console.log(`  ${ok ? "OK " : "LỖI"} [${n}] ${k} →`, line ? line.trim().slice(0, 60) : "(không có)")
  }
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
