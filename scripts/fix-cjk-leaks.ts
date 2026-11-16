// scripts/fix-cjk-leaks.ts — BB 34: vá lỗi trượt ngôn ngữ GLM (chữ Hán lọt vào bài live).
// 4 bài live bị lọt ký tự CJK: DML EN (推翻), Banking VI (性地), ML Reshaping VI
// (范式, 勾勒), What-ML VI ngày 13/11 (性地). Sửa tận gốc:
//   1. Vá contentMd trong DB bằng thay thế chính xác (đếm số lần thay — khớp mới cho qua)
//      + vá cả cache contentVi trên bài EN gốc (mirror của dòng VI)
//   2. Kiểm tra sau vá: 0 ký tự CJK trong bài — chưa sạch thì BÁO LỖI chứ không vá mù
//   3. syncLiveBloggerPost: dựng lại HTML từ DB đã vá → update đè post Blogger live
// Chạy: (unset DATABASE_URL; bun scripts/fix-cjk-leaks.ts)
import { db } from "../src/lib/db"
import { syncLiveBloggerPost } from "../src/lib/publish/adapters"

const CJK = /[\u4e00-\u9fff]/

type Fix = {
  prefix: string // prefix id dòng bài cần vá (dòng được đăng)
  enPrefix?: string // prefix bài EN gốc để vá cache contentVi (bài VI)
  label: string
  replaces: { from: string; to: string; expect: number }[]
}

const FIXES: Fix[] = [
  {
    prefix: "3d047a2e",
    label: "DML EN",
    replaces: [
      { from: "needed to推翻 observed results", to: "needed to overturn observed results", expect: 2 },
    ],
  },
  {
    prefix: "640e1990",
    enPrefix: "e4b1d022",
    label: "Banking VI",
    replaces: [
      { from: "đang hệ thống性地 thay đổi cơ cấu", to: "đang thay đổi một cách hệ thống cơ cấu", expect: 1 },
    ],
  },
  {
    prefix: "a2e73a1c",
    enPrefix: "6dd10cee",
    label: "ML Reshaping VI",
    replaces: [
      { from: "một sự thay đổi về范式", to: "một sự dịch chuyển mô hình", expect: 1 },
      { from: "và勾勒 ra những gì", to: "và phác thảo ra những gì", expect: 1 },
    ],
  },
  {
    prefix: "f0d1413e",
    enPrefix: "9eef3915",
    label: "What-ML VI (bài cũ 13/11)",
    replaces: [
      { from: "đã hệ thống性地 đánh giá", to: "đã đánh giá một cách hệ thống", expect: 1 },
    ],
  },
]

async function main() {
  const patchedIds: { id: string; label: string }[] = []
  for (const fix of FIXES) {
    console.log(`\n━━━ ${fix.label}`)
    const row = await db.article.findFirst({ where: { id: { startsWith: fix.prefix } } })
    if (!row) {
      console.log(`  ❓ không tìm thấy bài ${fix.prefix}`)
      continue
    }
    let md = row.contentMd ?? ""
    let allOk = true
    for (const r of fix.replaces) {
      const n = md.split(r.from).length - 1
      if (n !== r.expect) {
        console.log(`  ❌ cụm "${r.from}" xuất hiện ${n} lần (kỳ vọng ${r.expect}) — không vá, xem lại!`)
        allOk = false
        continue
      }
      md = md.split(r.from).join(r.to)
      console.log(`  🔧 vá ${n}×: "${r.from}" → "${r.to}"`)
    }
    if (!allOk) continue
    await db.article.update({ where: { id: row.id }, data: { contentMd: md } })
    if (CJK.test(md)) {
      console.log(`  ⛔ sau vá VẪN còn CJK — tạm dừng, cần xem thủ công!`)
      continue
    }
    console.log(`  ✅ DB đã sạch CJK`)
    // vá cả cache contentVi trên bài EN gốc (mirror nội dung dòng VI)
    if (fix.enPrefix) {
      const en = await db.article.findFirst({ where: { id: { startsWith: fix.enPrefix } } })
      if (en?.contentVi && CJK.test(en.contentVi)) {
        let cv = en.contentVi
        for (const r of fix.replaces) cv = cv.split(r.from).join(r.to)
        if (!CJK.test(cv)) {
          await db.article.update({ where: { id: en.id }, data: { contentVi: cv } })
          console.log(`  ✅ cache contentVi bài EN gốc cũng đã vá`)
        }
      }
    }
    patchedIds.push({ id: row.id, label: fix.label })
  }
  // vá các post live trên Blogger
  for (const { id, label } of patchedIds) {
    const out = await syncLiveBloggerPost(id)
    console.log(`${out.ok ? "✅" : "❌"} live ${label}: ${out.detail.slice(0, 110)}`)
    await new Promise((r) => setTimeout(r, 8000)) // nhịp nhẹ chống quota
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
