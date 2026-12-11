// ĐỢT 5 CH3 — KIỂM CHỨNG TỔNG THỂ SAU GHI DB (11/12/2026):
// đánh số toàn sách liên tục 1-96, khối ch3 [55]-[82] / khối ch4 [83]-[96], gov-scheme 1 mục [82],
// không trích treo 2 chương, chú giải khớp mục, render marked sạch, không ký tự Việt/CJK
import { PrismaClient } from "@prisma/client"
import { marked } from "marked"

const db = new PrismaClient()
const BOOK = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const CH3 = "da3926a2-b18c-4be0-938e-ad0a3c7010e0"
const CH4 = "cfbc638f-4c75-4655-ac7c-aaf5c4bce555"

const rows = await db.bookSection.findMany({ where: { bookId: BOOK }, select: { key: true, contentMd: true } })
const byKey = Object.fromEntries(rows.map((r) => [r.key, r.contentMd]))
const refs = byKey["references"]
const appx = byKey["appendix"]
let fail = 0

// 1) liên tục 1-96
const nums = [...refs.matchAll(/^\[(\d+)\]/gm)].map((m) => +m[1])
const uniq = new Set(nums)
const sorted = [...uniq].sort((a, b) => a - b)
const continuous = nums.length === 96 && uniq.size === 96 && sorted.every((n, i) => n === i + 1)
console.log(continuous ? "✓ References: 96 mục liên tục [1]-[96]" : "✗ LỖI đánh số refs")
if (!continuous) fail++

// 2) từng khối
for (const ch of ["Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4"]) {
  const block = refs.split("## " + ch)[1]?.split("## Chapter")[0] ?? ""
  const ns = [...block.matchAll(/^\[(\d+)\]/gm)].map((m) => +m[1])
  const okBlock = new Set(ns).size === ns.length
  console.log(`  khối ${ch}: ${ns.length} mục [${Math.min(...ns)}-${Math.max(...ns)}] ${okBlock ? "không trùng" : "TRÙNG SỐ!"}`)
}

// 3) gov-scheme đúng 1 mục [82] ở khối ch3; bandit [81] ở khối ch3
const govLines = [...refs.matchAll(/^\[(\d+)\] Hybrid Retrieval for Government Scheme[^\n]*/gm)].map((m) => m[0])
const govOK = govLines.length === 1 && govLines[0].startsWith("[82]")
console.log(govOK ? "✓ gov-scheme: 1 mục duy nhất [82] ở khối ch3" : `✗ gov-scheme sai: ${govLines.map((l) => l.slice(0, 30))}`)
if (!govOK) fail++
const banditOK = /(^|\n)\[81\] Adapting to Non-Stationary/m.test(refs.split("## Chapter 4")[0])
console.log(banditOK ? "✓ bandit-rag [81] trong khối ch3" : "✗ bandit-rag sai khối")
if (!banditOK) fail++

// 4) body ch3 & ch4: không trích treo
for (const [name, key, maxN] of [["ch3", `body:${CH3}`, 82], ["ch4", `body:${CH4}`, 96]]) {
  const cites = [...byKey[key].matchAll(/\[(\d+(?:, \d+)*)\]/g)].flatMap((m) => m[1].split(", ").map(Number))
  const dangling = [...new Set(cites)].filter((n) => !uniq.has(n))
  const outOfRange = [...new Set(cites)].filter((n) => n > maxN)
  console.log(
    dangling.length === 0 && outOfRange.length === 0
      ? `✓ body ${name}: ${cites.length} trích, không treo, không vượt [${maxN}]`
      : `✗ body ${name}: treo ${dangling.join(",")} / vượt ${outOfRange.join(",")}`,
  )
  if (dangling.length || outOfRange.length) fail++
}

// 5) appendix chú giải khớp mục refs theo số (ch3 28 + ch4 14)
const appxCh3 = appx.split("## Chapter 3")[1].split("## Chapter 4")[0]
const appxCh4 = appx.split("## Chapter 4")[1]
const a3 = [...appxCh3.matchAll(/\*\*\[(\d+)\] (.+?)[.:]/g)].map((m) => [+m[1], m[2]])
const a4 = [...appxCh4.matchAll(/\*\*\[(\d+)\] (.+?)[.:]/g)].map((m) => [+m[1], m[2]])
console.log(`✓ chú giải ch3: ${a3.length} | ch4: ${a4.length}`)
let mismatch = 0
for (const [n, t] of [...a3, ...a4]) {
  const ref = [...refs.matchAll(new RegExp(`^\\[${n}\\] (.+?) —`, "gm"))][0]
  if (!ref) { console.log("THIẾU ref", n); mismatch++; continue }
  if (!ref[1].toLowerCase().startsWith(t.toLowerCase().slice(0, 20))) {
    console.log(`KHÔNG KHỚP [${n}]: "${ref[1].slice(0, 40)}" vs "${t.slice(0, 40)}"`)
    mismatch++
  }
}
console.log(mismatch === 0 ? "✓ mọi chú giải khớp mục References" : `✗ ${mismatch} chú giải lệch`)
if (mismatch) fail++
const govAnnoOK = a3.some(([n, t]) => n === 82 && t.startsWith("Hybrid Retrieval for Government Scheme"))
console.log(govAnnoOK ? "✓ chú giải gov-scheme [82] nằm khối ch3" : "✗ chú giải gov-scheme chưa ở khối ch3")
if (!govAnnoOK) fail++

// 6) render marked sạch
for (const k of ["references", "appendix", `body:${CH3}`, `body:${CH4}`]) {
  const html = marked.parse(byKey[k], { async: false, gfm: true, breaks: false })
  const placeholder = /\{\{|undefined|NaN/.test(html)
  console.log(`render ${k.slice(0, 18)}: ${placeholder ? "CÓ PLACEHOLDER!" : "sạch"} | paras=${(html.match(/<p>/g) || []).length}`)
  if (placeholder) fail++
}

// 7) không dấu tiếng Việt / CJK trong body (cho phép ký tự toán Σ× đã dùng từ đợt 1-3)
for (const [name, key] of [["ch3", `body:${CH3}`], ["ch4", `body:${CH4}`]]) {
  const bad = [...byKey[key].matchAll(/[\u00c0-\u00c3\u00e0-\u00e3\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01af\u01b0\u1ea0-\u1ef9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g)].map((m) => m[0])
  console.log(`body ${name} ký tự Việt/CJK: ${bad.length ? bad.join("") : "sạch"}`)
  if (bad.length) fail++
}

// 8) outline: đếm từ mỗi chương đã biên tập
const chapters = await db.chapter.findMany({ where: { bookId: BOOK }, orderBy: { order: "asc" }, select: { id: true, title: true } })
for (const ch of chapters) {
  const body = byKey[`body:${ch.id}`] ?? ""
  console.log(`ch"${ch.title.slice(0, 46)}" → ${body ? (body.match(/\S+/g) || []).length + " từ" : "CHƯA BIÊN TẬP"}`)
}
console.log(fail === 0 ? "\n=== KIỂM CHỨNG ĐẠT HẾT ===" : `\n=== ${fail} LỖI ===`)
await db.$disconnect()
