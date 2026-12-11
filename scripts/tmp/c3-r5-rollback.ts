// ĐỢT 5 CH3 — rollback 3 section (references, appendix, body:ch4) về trạng thái TRƯỚC finalize
// (finalize vừa chạy với map dồn sai: +2 đều tạo lỗ [89]; body:ch3 mới giữ nguyên vì không dính map)
import { PrismaClient } from "@prisma/client"
import { readFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH4 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555"

async function main() {
  const refs = readFileSync("scripts/tmp/c3-r5-refs.txt", "utf-8")
  const appx = readFileSync("scripts/tmp/c3-r5-appendix.txt", "utf-8")
  const body4 = readFileSync("scripts/tmp/c3-r5-ch4-body.md", "utf-8")
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: refs } })
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: appx } })
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: `body:${CH4}` } }, data: { contentMd: body4 } })
  const n = [...refs.matchAll(/^\[(\d+)\]/gm)].map((m) => +m[1])
  console.log("rollback xong — refs:", n.length, "mục, min", Math.min(...n), "max", Math.max(...n))
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
