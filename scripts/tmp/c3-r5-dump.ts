// ĐỢT 5 CH3 (11/12/2026): dump trạng thái DB trước khi rà mở rộng —
// body ch3, body ch4, references (đã chứa khối ch4 [81]-[95]), appendix (đã chứa khối ch3+ch4).
import { PrismaClient } from "@prisma/client"
import { writeFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0"
const CH4 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555"

async function main() {
  const sections = await db.bookSection.findMany({
    where: { bookId: BOOK, key: { in: [`body:${CH3}`, `body:${CH4}`, "references", "appendix"] } },
    select: { key: true, contentMd: true, updatedAt: true },
  })
  const byKey = Object.fromEntries(sections.map((s) => [s.key, s]))
  const out: Record<string, string> = {
    "scripts/tmp/c3-r5-ch3-body.md": byKey[`body:${CH3}`].contentMd,
    "scripts/tmp/c3-r5-ch4-body.md": byKey[`body:${CH4}`].contentMd,
    "scripts/tmp/c3-r5-refs.txt": byKey["references"].contentMd,
    "scripts/tmp/c3-r5-appendix.txt": byKey["appendix"].contentMd,
  }
  for (const [file, content] of Object.entries(out)) {
    writeFileSync(file, content)
    console.log(file, "→", (content.match(/\S+/g) || []).length, "từ")
  }
  // tóm tắt nhanh khối references theo chương
  const refs = byKey["references"].contentMd
  const chapters = [...refs.matchAll(/^## Chapter (\d+) — (.+)$/gm)]
  for (const m of chapters) console.log("REFBLOCK ch", m[1], "—", m[2].slice(0, 60))
  const nums = [...refs.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]))
  console.log("tổng mục refs:", nums.length, "| min:", Math.min(...nums), "| max:", Math.max(...nums))
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
