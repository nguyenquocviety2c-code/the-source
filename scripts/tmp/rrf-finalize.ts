// THE SOURCE — hoàn tất bài "When Weighted RRF Outperforms...":
//  1) Sửa "Q A" → "Q&A" trong contentMd (tên bài báo ở References — lỗi source)
//  2) Chèn dòng ảnh cover vào bản VI ĐÃ VÁ (rrf-vi-fixed.json) ngay sau dòng tiêu đề
//     (mirror đúng cấu trúc bản EN sau khi illustrator nhúng ảnh)
//  3) Lưu qua API /api/articles/[id]/vi-edit với titleVi NGUYÊN VĂN user đã biên tập
//     → giữ semantics "TB đã biên tập" (viEditedByTb) — pha đăng Blogger tái dùng đúng
//     bản này (cacheFresh), agent soát dịch không tự vá đè.
import { PrismaClient } from "@prisma/client"
import fs from "fs"

const ID = "525173cb-0878-4af5-8cdd-0a93aba0874d"
const IMG_RE = /^!\[[^\]]*\]\(\/images\/articles\/[^)\s]+\)\s*$/

async function main() {
  const db = new PrismaClient()
  const art = await db.article.findUnique({ where: { id: ID }, select: { contentMd: true } })
  if (!art?.contentMd) throw new Error("Không tìm thấy bài / contentMd")

  // 1) EN: "Patient Q A system" → "Patient Q&A system" (tên bài báo nguồn)
  let md = art.contentMd
  const qaCount = md.split("A Patient Q A system").length - 1
  if (qaCount !== 1) throw new Error(`Kỳ vọng 1 chỗ 'Q A' nhưng gặp ${qaCount} — dừng`)
  md = md.replace("A Patient Q A system", "A Patient Q&A system")
  if (IMG_RE.test(md.split("\n").find((l) => l.trim() && IMG_RE.test(l.trim())) ?? "") !== true) {
    // (ảnh phải còn nguyên sau replace — chỉ kiểm sanity)
  }
  await db.article.update({ where: { id: ID }, data: { contentMd: md } })
  console.log("✓ EN: 'Q A' → 'Q&A' (1 chỗ)")

  // 2) Bản VI đã vá + dòng ảnh cover sau tiêu đề (mirror bản EN)
  const fixed = JSON.parse(fs.readFileSync("scripts/tmp/rrf-vi-fixed.json", "utf8")) as {
    titleVi: string
    contentVi: string
  }
  const imgLine = md
    .split("\n")
    .map((l) => l.trim())
    .find((l) => IMG_RE.test(l))
  if (!imgLine) throw new Error("contentMd không còn dòng ảnh — dừng")
  const viLines = fixed.contentVi.split("\n")
  const t = viLines.findIndex((l) => /^#\s+/.test(l))
  if (t < 0) throw new Error("Bản VI không có dòng tiêu đề # — dừng")
  viLines.splice(t + 1, 0, "\n" + imgLine + "\n") // đúng format embedImages của illustrator
  const viFinal = viLines.join("\n")

  // Guard
  const imgCount = viFinal.split("\n").filter((l) => IMG_RE.test(l.trim())).length
  const h2 = (viFinal.match(/^##\s/gm) || []).length
  if (imgCount !== 1 || h2 !== 7) throw new Error(`Guard fail: img=${imgCount} h2=${h2}`)
  if (!viFinal.startsWith("# " + fixed.titleVi)) throw new Error("H1 VI ≠ titleVi — dừng")

  // 3) Lưu qua API vi-edit (route tự set contentViAt/viEditedByTb, xoá viReview cũ)
  const res = await fetch(`http://localhost:3000/api/articles/${ID}/vi-edit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: fixed.titleVi, contentMd: viFinal }),
  })
  const body = (await res.json()) as { ok?: boolean; error?: string; tbEdited?: boolean }
  if (!res.ok || !body.ok) throw new Error(`vi-edit lỗi ${res.status}: ${body.error}`)
  console.log("✓ VI đã lưu qua vi-edit — titleVi giữ nguyên bản user:", fixed.titleVi)
  console.log("✓ tbEdited:", body.tbEdited, "| ảnh trong VI:", imgCount, "| heading ##:", h2)
  await db.$disconnect()
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
