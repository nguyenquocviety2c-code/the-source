// ASSESSMENT SÁCH "Bản đồ các hệ thống RAG hiện đại" — dữ liệu thực để đánh giá tính khả thi thương mại bản EN
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  // 1. Sách — lấy đúng cuốn RAG
  const allBooks = await db.book.findMany()
  for (const b of allBooks) console.log(`  [book] ${b.slug} — ${b.title}`)
  const book = await db.book.findUnique({
    where: { slug: "ban-do-cac-he-thong-rag-hien-dai" },
    include: { chapters: { orderBy: { order: "asc" } } },
  })
  if (!book) {
    console.log("KHÔNG có sách trong DB")
    return
  }
  console.log(`SÁCH: ${book.title}`)
  console.log(`  subtitle: ${book.subtitle ?? "—"}`)
  console.log(`  description: ${book.description ?? "—"}`)

  // 2. Bài thuộc sách (chapterId != null)
  const arts = await db.article.findMany({
    where: { chapterId: { not: null }, lang: "en" },
    include: { chapter: true, reviews: true },
  })
  const statusOrder: Record<string, number> = {}
  const perStatus = new Map<string, number>()
  for (const a of arts) perStatus.set(a.status, (perStatus.get(a.status) ?? 0) + 1)
  console.log(`\nBÀI TRONG SÁCH (EN): ${arts.length}`)
  for (const [s, n] of perStatus) console.log(`  ${s}: ${n}`)
  void statusOrder

  const words = arts.map((a) => a.wordCount ?? 0)
  const totalWords = words.reduce((x, y) => x + y, 0)
  console.log(`  tổng từ EN: ${totalWords.toLocaleString("vi-VN")} · trung bình/bài: ${Math.round(totalWords / Math.max(arts.length, 1))}`)

  const scored = arts.filter((a) => a.reviews.length > 0)
  const best = scored.map((a) => Math.max(...a.reviews.map((r) => r.total)))
  const avgScore = best.reduce((x, y) => x + y, 0) / Math.max(best.length, 1)
  console.log(`  điểm chấm cao nhất/bài: TB ${avgScore.toFixed(2)} (thang 10) · min ${Math.min(...best).toFixed(2)} · max ${Math.max(...best).toFixed(2)} · số bài có điểm: ${best.length}`)

  // 3. Theo chương
  console.log("\nTHEO CHƯƠNG:")
  const byCh = new Map<string, typeof arts>()
  for (const a of arts) {
    const k = `${a.chapter?.order}||${a.chapter?.title}`
    if (!byCh.has(k)) byCh.set(k, [])
    byCh.get(k)!.push(a)
  }
  for (const [k, list] of [...byCh.entries()].sort((x, y) => Number(x[0].split("||")[0]) - Number(y[0].split("||")[0]))) {
    const pub = list.filter((a) => a.status === "published").length
    const g2 = list.filter((a) => a.status === "pending_gate2" || a.status === "approved").length
    const w = list.reduce((s, a) => s + (a.wordCount ?? 0), 0)
    console.log(`  ch${k.split("||")[0]} ${k.split("||")[1].slice(0, 40)}: ${list.length} bài (đăng ${pub} · chờ2/approved ${g2}) · ${w.toLocaleString("vi-VN")} từ`)
  }

  // 4. Bài thường chưa vào sách vẫn có thể được gán sau
  const extra = await db.article.count({ where: { chapterId: null, lang: "en", status: "published" } })
  console.log(`\nBài thường (ngoài sách) đã đăng: ${extra} — nguồn bổ sung nếu cần`)

  // 5. Mẫu 8 tiêu đề ngẫu nhiên ở 3 chương khác nhau để cảm độ phủ đề tài
  const sample = arts.filter((a) => a.status === "published").slice(0, 60)
  console.log("\nMẪU TIÊU ĐỀ (đăng rồi):")
  for (let i = 0; i < sample.length; i += Math.max(1, Math.floor(sample.length / 8))) {
    const a = sample[i]
    console.log(`  ch${a.chapter?.order} · ${a.title.slice(0, 80)}`)
  }

  // 6. Nguồn trích dẫn thực tế của các bài sách
  const srcCount = await db.articleSource.count({ where: { article: { chapterId: { not: null } } } })
  const uniqSrc = await db.source.count()
  console.log(`\nTRÍCH DẪN: ${srcCount} dòng trích-nhận trong bài sách · kho nguồn tổng: ${uniqSrc}`)

  // 7. Bài VI (translation pipeline đã chạy tới đâu)
  const viCount = await db.article.count({ where: { chapterId: { not: null }, lang: "vi" } })
  console.log(`Bản VI đã dịch trong sách: ${viCount}`)
}

main().finally(() => db.$disconnect())
