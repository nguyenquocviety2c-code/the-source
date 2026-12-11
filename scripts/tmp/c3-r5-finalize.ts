// ĐỢT 5 CH3 "Fusion & Rerank" — RÀ SOÁT MỞ RỘNG (TB chỉ thị 11/12/2026):
// 1) body ch3 giãn nở 4.023 → ~8.100 từ (khôi phục worklist đợt 4 + giãn chiều sâu) — ghi DB
// 2) Thêm 2 nguồn mới khối ch3: bandit-rag = [81], gov-scheme = [82] (TB duyệt biểu)
// 3) Dồn khối ch4 [81]-[95] → [83]-[97] (gov-scheme cũ [87] thống nhất thành [82] mọi nơi,
//    vì cùng nguồn — mục tham chiếu + chú giải chuyển về khối ch3 nơi xuất hiện đầu)
// 4) Idempotent: nếu đã ghi thì thoát
import { PrismaClient } from "@prisma/client"
import { readFileSync } from "node:fs"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0"
const CH4 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555"

// 2 nguồn mới của chương 3 (số TB duyệt: [81] bandit-rag + [82] gov-scheme)
const NEW3 = [
  { n: 81, title: "Adapting to Non-Stationary Environments: Multi-Armed Bandit Enhanced RAG on Knowledge Graphs", venue: "AAAI", year: "2025", doi: "10.1609/aaai.v39i12.33380" },
  { n: 82, title: "Hybrid Retrieval for Government Scheme Search in English and Marathi", venue: "arXiv", year: "2026" },
]

// Map dồn số khối ch4: [81]-[86] dồn +2; 87 (gov-scheme) → 82 (chuyển về khối ch3);
// [88]-[95] dồn +1 (gov rời khối nên tổng 96 mục, khối ch4 = [83]-[96] liên tục)
const SHIFT: Record<number, number> = {
  81: 83, 82: 84, 83: 85, 84: 86, 85: 87, 86: 88, 87: 82,
  88: 89, 89: 90, 90: 91, 91: 92, 92: 93, 93: 94, 94: 95, 95: 96,
}
const remap = (n: number) => SHIFT[n] ?? n

function remapCitationGroups(text: string): string {
  // mọi nhóm [n] / [n, m, ...] → map từng số MỘT lần qua (không xâu chuỗi), giữ thứ tự trong nhóm
  return text.replace(/\[(\d+(?:,\s*\d+)*)\]/g, (_m, group: string) => {
    const nums = group.split(",").map((s) => Number(s.trim()))
    return `[${nums.map(remap).join(", ")}]`
  })
}

async function main() {
  const draft = readFileSync("scripts/tmp/c3-r5-draft.md", "utf-8")
  const annotations = readFileSync("scripts/tmp/c3-r5-annotations.md", "utf-8").trimEnd()

  // ── kiểm tra hợp lệ body mới trước khi ghi ──
  const nums = [...new Set([...draft.matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap((m) => m[1].split(", ").map(Number)))]
  const bad = nums.filter((n) => n < 1 || n > 82)
  if (bad.length) throw new Error(`Số trích ngoài [1]-[82]: ${bad.join(",")}`)
  for (const s of NEW3) if (!nums.includes(s.n)) throw new Error(`Nguồn mới [${s.n}] không được trích trong body`)
  if (/\{\{|\}\}|TODO|XXX|undefined|NaN/.test(draft)) throw new Error("Body còn placeholder")
  const bodyWords = (draft.match(/\S+/g) || []).length
  const citeCount = [...draft.matchAll(/\[\d+(?:,\s*\d+)*\]/g)].length
  const groups = [...draft.matchAll(/\[\d+(?:,\s*\d+)+\]/g)].length
  console.log(`body mới: ${bodyWords} từ | trích: ${citeCount} (nhóm gộp ${groups}) | nguồn duy nhất: ${nums.length}`)

  // ── đọc 3 section từ DB ──
  const keys = [`body:${CH3}`, `body:${CH4}`, "references", "appendix"]
  const rows = await db.bookSection.findMany({ where: { bookId: BOOK, key: { in: keys } } })
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.contentMd]))
  for (const k of keys) if (!byKey[k]) throw new Error(`Thiếu section ${k}`)

  // ── guard idempotent: refs đã có [81] Adapting trong khối ch3? ──
  const refs0 = byKey["references"]
  const ch3Block0 = refs0.split("## Chapter 4")[0]
  if (/^\[81\] Adapting to Non-Stationary/m.test(ch3Block0)) {
    console.log("ĐÃ GHI đợt 5 rồi (refs khối ch3 đã chứa [81]) — thoát, không ghi lại")
    await db.$disconnect()
    return
  }

  // ════ 1) body ch3 ════
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: `body:${CH3}` } }, data: { contentMd: draft } })
  console.log("body:ch3 → đã ghi bản giãn nở")

  // ════ 2) References ════
  // chèn 2 dòng mới vào cuối khối ch3 (ngay trước "## Chapter 4")
  const newLines = NEW3.map((s) => {
    const doiPart = s.doi ? ` DOI: ${s.doi}.` : ""
    return `[${s.n}] ${s.title} — ${s.venue} (${s.year}).${doiPart}`
  })
  let refs = refs0.replace(
    "\n\n## Chapter 4 —",
    `\n\n${newLines.join("\n\n")}\n\n## Chapter 4 —`,
  )
  // tách khối ch4, xóa dòng [87] gov-scheme cũ (chuyển về khối ch3), dồn số dòng đầu [n]
  const head = refs.split("## Chapter 4 —")[0]
  let ch4 = "## Chapter 4 —" + refs.split("## Chapter 4 —")[1]
  const govLine = ch4.split("\n").find((l) => /^\[87\] Hybrid Retrieval for Government Scheme Search/.test(l))
  if (!govLine) throw new Error("Không tìm thấy dòng [87] gov-scheme trong khối ch4 refs")
  ch4 = ch4.split("\n").filter((l) => !/^\[87\] Hybrid Retrieval for Government Scheme Search/.test(l)).join("\n")
  ch4 = ch4.replace(/^\[(\d+)\]/gm, (m, n: string) => `[${remap(Number(n))}]`)
  refs = head + ch4
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "references" } }, data: { contentMd: refs } })
  const refCount = [...refs.matchAll(/^\[(\d+)\]/gm)].length
  console.log(`references → ${refCount} mục (chèn [81][82] khối ch3, dồn khối ch4, xóa [87] trùng)`)

  // ════ 3) body ch4: dồn mọi trích theo map ════
  const body4 = byKey[`body:${CH4}`]
  const body4New = remapCitationGroups(body4)
  const changed = body4New !== body4
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: `body:${CH4}` } }, data: { contentMd: body4New } })
  console.log(`body:ch4 → dồn ${changed ? "ĐÃ THỰC HIỆN" : "không đổi"} (trích [87]→[82], [81]→[83] … [95]→[97])`)

  // ════ 4) Appendix ════
  let appx = byKey["appendix"]
  // 4a) khối ch3: chèn 2 chú giải mới trước "### Datasets and evaluation metrics" CỦA KHỐI CH3
  const beforeCh4 = appx.split("## Chapter 4 —")[0]
  const ch3AppxPart = beforeCh4.split("## Chapter 3 —")[1]
  if (!ch3AppxPart) throw new Error("Không tìm thấy khối Chapter 3 trong appendix")
  const dsIdx = ch3AppxPart.indexOf("### Datasets and evaluation metrics")
  if (dsIdx < 0) throw new Error("Không tìm '### Datasets and evaluation metrics' trong khối ch3 appendix")
  const ch3AppxNew = ch3AppxPart.slice(0, dsIdx) + annotations + "\n\n" + ch3AppxPart.slice(dsIdx)
  // 4b) khối ch4: xóa chú giải [87] gov-scheme, dồn số chú giải còn lại
  let ch4Appx = "## Chapter 4 —" + appx.split("## Chapter 4 —")[1]
  const govAnno = ch4Appx.split("\n\n").find((p) => /^\*\*\[87\] Hybrid Retrieval for Government Scheme Search/.test(p))
  if (!govAnno) throw new Error("Không tìm thấy chú giải [87] gov-scheme trong appendix khối ch4")
  ch4Appx = ch4Appx.split("\n\n").filter((p) => !/^\*\*\[87\] Hybrid Retrieval for Government Scheme Search/.test(p)).join("\n\n")
  ch4Appx = ch4Appx.replace(/\*\*\[(\d+)\]/g, (m, n: string) => `**[${remap(Number(n))}]`)
  appx = beforeCh4.replace("## Chapter 3 —" + ch3AppxPart, "## Chapter 3 —" + ch3AppxNew) + ch4Appx
  await db.bookSection.update({ where: { bookId_key: { bookId: BOOK, key: "appendix" } }, data: { contentMd: appx } })
  console.log("appendix → +2 chú giải [81][82] khối ch3; khối ch4 dồn số, chú giải gov-scheme chuyển khối")

  // ════ 5) verify nhanh sau ghi ════
  const check = await db.bookSection.findMany({ where: { bookId: BOOK, key: { in: keys } }, select: { key: true, contentMd: true } })
  const ck = Object.fromEntries(check.map((c) => [c.key, c.contentMd]))
  const refNums = [...ck["references"].matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]))
  const uniq = new Set(refNums)
  const continuous = refNums.length === 97 && uniq.size === 97 && Math.min(...refNums) === 1 && Math.max(...refNums) === 97
  console.log(`refs: ${refNums.length} mục, duy nhất ${uniq.size}, liên tục 1-97: ${continuous ? "ĐẠT" : "LỖI"}`)
  const b3 = [...ck[`body:${CH3}`].matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap((m) => m[1].split(", ").map(Number))
  const b4 = [...ck[`body:${CH4}`].matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap((m) => m[1].split(", ").map(Number))
  const dangling3 = [...new Set(b3)].filter((n) => !uniq.has(n))
  const dangling4 = [...new Set(b4)].filter((n) => !uniq.has(n))
  console.log(`body ch3: ${(ck[`body:${CH3}`].match(/\S+/g) || []).length} từ, trích treo: ${dangling3.length ? dangling3.join(",") : "không"} | body ch4: ${dangling4.length ? dangling4.join(",") : "không treo"}`)
  console.log(`body ch4 trích [82] (gov tái dùng): ${b4.includes(82)} | [81] bandit không xuất hiện ch4: ${!b4.includes(81)}`)
  for (const k of keys) console.log("VERIFY", k.slice(0, 22), "→", (ck[k].match(/\S+/g) || []).length, "từ")
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
