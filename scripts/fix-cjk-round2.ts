// scripts/fix-cjk-round2.ts — BB 34.1: vá các điểm rò rỉ chữ Hán của lượt dịch chunk
// + dòng tiêu đề stale trong contentMd, rồi vá bài live Blogger.
// Mỗi thay thế yêu cầu khớp đúng số lần kỳ vọng — không khớp thì BÁO LỖI không vá mù.
// Chạy: (unset DATABASE_URL; bun scripts/fix-cjk-round2.ts)
import { db } from "../src/lib/db"
import { syncLiveBloggerPost } from "../src/lib/publish/adapters"

const CJK = /[\u4e00-\u9fff]/

type Fix = {
  prefix: string
  label: string
  replaces: { from: string; to: string; expect: number }[]
  titleLine?: string // thay dòng # tiêu đề stale trong contentMd (khớp tiền tố "# ")
}

const FIXES: Fix[] = [
  {
    prefix: "7ec4f00c",
    label: "Creative VI",
    replaces: [
      { from: "cho việc构思 (ideation)", to: "cho việc lên ý tưởng (ideation)", expect: 1 },
      { from: "chức năng构思 hơn", to: "chức năng lên ý tưởng hơn", expect: 1 },
    ],
    titleLine: "NGHỊCH LÝ SÁNG TẠO: AI SINH TẠO ĐANG TÁI ĐỊNH HÌNH SÁNG TẠO CỦA CON NGƯỜI",
  },
  {
    prefix: "b10ffc3f",
    label: "DML VI",
    replaces: [
      { from: "sẽ进一步增强 tính tiếp cận", to: "sẽ tiếp tục củng cố tính tiếp cận", expect: 1 },
      { from: "một sự thay đổi trong范式 (paradigm)", to: "một sự thay đổi về mô hình (paradigm)", expect: 1 },
    ],
  },
  {
    prefix: "a2e73a1c",
    label: "ML Reshaping VI",
    replaces: [
      { from: "một sự thay đổi về范式", to: "một sự dịch chuyển mô hình", expect: 1 },
    ],
    titleLine: "HỌC MÁY ĐANG ĐỔI MỚI NGHIÊN CỨU KHOA HỌC XÃ HỘI",
  },
  {
    prefix: "f0d1413e",
    label: "What-ML VI",
    replaces: [
      { from: "quyền tự do裁量 của thẩm phán", to: "quyền tự do cân nhắc của thẩm phán", expect: 1 },
      { from: "đã đánh giá过高 mức độ", to: "đã đánh giá quá cao mức độ", expect: 1 },
      { from: "cân bằng giữa校准 (calibration)", to: "cân bằng giữa hiệu chuẩn (calibration)", expect: 1 },
    ],
  },
]

async function main() {
  const synced: { id: string; label: string }[] = []
  for (const fix of FIXES) {
    console.log(`\n━━━ ${fix.label}`)
    const row = await db.article.findFirst({ where: { id: { startsWith: fix.prefix } } })
    if (!row) {
      console.log(`  ❓ không tìm thấy bài`)
      continue
    }
    let md = row.contentMd ?? ""
    let allOk = true
    for (const r of fix.replaces) {
      const n = md.split(r.from).length - 1
      if (n !== r.expect) {
        console.log(`  ❌ cụm xuất hiện ${n} lần (kỳ vọng ${r.expect}): "${r.from.slice(0, 50)}"`)
        allOk = false
        continue
      }
      md = md.split(r.from).join(r.to)
      console.log(`  🔧 vá: "${r.from.slice(0, 42)}" → "${r.to.slice(0, 42)}"`)
    }
    if (!allOk) continue
    if (fix.titleLine) {
      const lines = md.split("\n")
      const tIdx = lines.findIndex((l) => /^#\s+/.test(l))
      if (tIdx >= 0) {
        lines[tIdx] = `# ${fix.titleLine}`
        md = lines.join("\n")
        console.log(`  🔧 đồng bộ dòng tiêu đề contentMd → "${fix.titleLine.slice(0, 50)}"`)
      }
    }
    if (CJK.test(md)) {
      const leak = md.match(/[\u4e00-\u9fff]+/g)?.join(", ")
      console.log(`  ⛔ vẫn còn CJK (${leak?.slice(0, 40)}) — DỪNG, xem thủ công!`)
      continue
    }
    await db.article.update({ where: { id: row.id }, data: { contentMd: md } })
    // đồng bộ cache EN (mirror)
    const parentId = row.parentArticleId
    if (parentId) {
      await db.article.update({ where: { id: parentId }, data: { contentVi: md } })
    }
    console.log(`  ✅ DB sạch CJK (dòng VI + cache EN)`)
    synced.push({ id: row.id, label: fix.label })
  }
  for (const { id, label } of synced) {
    const out = await syncLiveBloggerPost(id)
    console.log(`${out.ok ? "✅" : "❌"} live ${label}: ${out.detail.slice(0, 90)}`)
    await new Promise((r) => setTimeout(r, 9000))
  }
  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
