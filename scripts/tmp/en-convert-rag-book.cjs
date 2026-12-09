// 09/12/2026 · TB chỉ thị: sách RAG dùng PHIÊN BẢN TIẾNG ANH.
//   1) Book: title/subtitle/description EN + lang='en' + author='Nguyễn Quốc Việt'
//   2) 9 tên chương VI → EN (khớp theo order + title VI hiện tại)
//   3) Lưu Lời nói đầu (preface EN) vào BookSection — mục biên tập đầu tiên
// Idempotent — chạy lại không sinh trùng.
// Chạy: bash scripts/ts-env-restore.sh; node scripts/tmp/en-convert-rag-book.cjs
require('dotenv').config({ override: true })
const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

const RAG_SLUG = 'ban-do-cac-he-thong-rag-hien-dai'

const BOOK_EN = {
  title: 'A Map of Modern RAG Systems',
  subtitle:
    'Nine chapters from naive RAG to agentic and security: HyDE, RRF, Contextual Retrieval, RAPTOR, HippoRAG, Self-RAG, CRAG, Adaptive-RAG, FLARE, LongRAG, RAGAS, corpus poisoning…',
  description:
    'Tập hợp 9 chương về kiến trúc RAG hiện đại — mỗi chương 1 chủ đề, nhiều bài, khuôn: nguyên lý → hiện thực trong THE SOURCE → khi nào chọn. Góc khác biệt: mọi chương đối chiếu hệ thống production thật (~1.300 nguồn, Hybrid GraphRAG + Agentic Verifier), không review paper suông. Chỉ thị TB 09/12: bản in sách dùng TIẾNG ANH — bài lấy bản gốc EN, chương đặt tên EN.',
  lang: 'en',
  author: 'Nguyễn Quốc Việt',
}

// order thực tế trong DB: 0,1,2,3,4,5,6,8,9 (ch7 đã gộp từ trước) — hiển thị theo vị trí
const CHAPTER_EN = [
  { order: 0, vi: 'Bản đồ tiến hoá RAG', en: 'The RAG Evolution Map' },
  { order: 1, vi: 'Biến đổi truy vấn — sửa ở đầu vào', en: 'Query Transformation — Fixing the Input' },
  { order: 2, vi: 'Fusion & Rerank — hợp nhất nhiều luồng retrieval', en: 'Fusion & Rerank — Merging Retrieval Streams' },
  { order: 3, vi: 'Đơn vị retrieval & nhúng ngữ cảnh', en: 'Retrieval Units & Contextual Embeddings' },
  { order: 4, vi: 'Cây tóm tắt & đồ thị tri thức', en: 'Summary Trees & Knowledge Graphs' },
  { order: 5, vi: 'Tự phản tư & sửa lỗi retrieval', en: 'Self-Reflection & Retrieval Error Correction' },
  { order: 6, vi: 'Router, retrieve chủ động & Agentic RAG', en: 'Routers, Active Retrieval & Agentic RAG' },
  { order: 8, vi: 'Đo lường RAG — RAGAS, golden set & LLM-as-judge', en: 'Measuring RAG — RAGAS, Golden Sets & LLM-as-Judge' },
  { order: 9, vi: 'Bảo mật RAG — phòng thủ kho tri thức', en: 'RAG Security — Defending the Knowledge Base' },
]

async function main() {
  const book = await db.book.findUnique({ where: { slug: RAG_SLUG }, include: { chapters: true } })
  if (!book) throw new Error('Không tìm thấy sách RAG — chạy seed-books.ts trước')
  await db.book.update({ where: { id: book.id }, data: BOOK_EN })
  console.log(`✓ Sách → "${BOOK_EN.title}" · lang=en · tác giả ${BOOK_EN.author}`)

  let renamed = 0
  for (const c of CHAPTER_EN) {
    const ch = book.chapters.find((x) => x.order === c.order)
    if (!ch) { console.log(`  ⚠ không có chương order=${c.order} — bỏ qua`); continue }
    await db.chapter.update({ where: { id: ch.id }, data: { title: c.en } })
    renamed++
  }
  console.log(`✓ Đổi tên ${renamed}/${CHAPTER_EN.length} chương sang tiếng Anh`)

  const prefacePath = path.join(__dirname, 'preface-rag-book.md')
  const preface = fs.readFileSync(prefacePath, 'utf8').trim()
  if (!preface.startsWith('# Preface')) throw new Error('File preface không đúng khuôn')
  const words = preface.split(/\s+/).filter(Boolean).length
  await db.bookSection.upsert({
    where: { bookId_key: { bookId: book.id, key: 'preface' } },
    create: { bookId: book.id, key: 'preface', contentMd: preface },
    update: { contentMd: preface },
  })
  console.log(`✓ Lời nói đầu (Preface EN) đã lưu — ${words} từ`)

  const out = await db.book.findUnique({
    where: { id: book.id },
    include: { chapters: { orderBy: { order: 'asc' } }, sections: true },
  })
  console.log('— KẾT QUẢ:')
  console.log(`  ${out.title} (${out.lang}) · ${out.author}`)
  for (const ch of out.chapters) console.log(`  [ord ${ch.order}] ${ch.title}`)
  console.log(`  sections: ${out.sections.map((s) => `${s.key}(${s.contentMd.length} ký tự)`).join(', ') || '(trống)'}`)
  await db.$disconnect()
}

main().catch((e) => { console.error(e); process.exit(1) })
