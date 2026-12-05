// Soát chất lượng 2 bài mới lên Cổng 2 (135 Search-o1, 136 Step-back):
// từ khoá "NGUỒN GỐC SỐ LIỆU" (chỉ thị TB 03/12), ảnh trong contentMd, nguồn, contentVi.
import { db } from "../../src/lib/db"

for (const code of ["IDEA-2026-11-135", "IDEA-2026-11-136", "IDEA-2026-11-137"]) {
  const arts = await db.article.findMany({
    where: { project: { code }, parentArticleId: null },
    select: {
      id: true, title: true, slug: true, status: true, wordCount: true, contentMd: true,
      contentVi: true, titleVi: true, summary: true,
      reviews: { select: { reviewer: true, total: true, verdict: true } },
      sources: { include: { source: { select: { title: true, doi: true, venue: true, pubDate: true } } } },
    },
  })
  for (const a of arts) {
    console.log(`\n═════ ${code} — ${a.status} ═════`)
    console.log(`tiêu đề: ${a.title}`)
    console.log(`số từ: ${a.wordCount} · ${a.reviews.length} review · điểm TB: ${(a.reviews.reduce((s, r) => s + r.total, 0) / (a.reviews.length || 1)).toFixed(2)}`)
    for (const r of a.reviews.sort((x, y) => x.reviewer.localeCompare(y.reviewer)))
      console.log(`  ${r.reviewer}: ${r.total} ${r.verdict ? "PASS" : "FAIL"}`)
    const md = a.contentMd ?? ""
    const imgs = [...md.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)]
    console.log(`ảnh trong bài: ${imgs.length} → ${imgs.map((m) => m[2]).join(" · ") || "(không có)"}`)
    console.log(`contentVi: ${a.contentVi ? a.contentVi.length + " ký tự" : "(chưa có)"} · titleVi: ${a.titleVi ? "có" : "—"}`)
    console.log(`nguồn trích: ${a.sources.length}`)
    for (const s of a.sources.slice(0, 8)) {
      console.log(`  [${s.citationNo}] ${s.source.title.slice(0, 80)}${s.source.doi ? " · doi:" + s.source.doi : ""}`)
    }
    // rà chỉ thị NGUỒN GỐC SỐ LIỆU: có đoạn "Nghiên cứu" / "thử nghiệm" nêu tên + cách triển khai
    const ngl = md.match(/(Nghiên cứu [A-Z][^.\n]{3,60})/g)
    console.log(`gợi ý tên nghiên cứu trong bài: ${ngl?.slice(0, 6).join(" | ") ?? "(thưa — soát tay)"}`)
    console.log(`mở đầu: ${md.slice(0, 240).replace(/\n+/g, " ")}`)
  }
}
await db.$disconnect()
