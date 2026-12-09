// SEED GIÁ SÁCH (28/11/2026 — TB chỉ thị: module Dự án = tập hợp các dự án có kế
// hoạch chuyển thành sách; gom các bài kiến trúc RAG thành một dự án sách RAG).
// Book 1 — "A Map of Modern RAG Systems": gom 13 charter RAGS-00…12
//   (scripts/seed-series-projects.ts · docs/SERIES-RAG-SYSTEMS.md).
//   09/12 TB chỉ thị: sách dùng PHIÊN BẢN TIẾNG ANH — title/subtitle EN,
//   lang='en' (bài biên tập/xuất lấy bản gốc EN), author=Nguyễn Quốc Việt.
// Book 2 — "Tâm lý học × Machine Learning": gom 13 charter psych theo đúng thứ tự
//   scripts/insert-psych-charters.ts (Hebb → attention/RLHF → digital phenotyping).
// Idempotent: upsert Book theo slug; gán lại bookId + chapterOrder cho charter.
// Chạy: bash scripts/ts-env-restore.sh; bun run --env-file=.env scripts/seed-books.ts
import { db } from "../src/lib/db"

const RAG_SLUG = "ban-do-cac-he-thong-rag-hien-dai"
const PSYCH_SLUG = "tam-ly-hoc-va-machine-learning"

const RAG_DESCRIPTION =
  "Tập hợp 9 chương về kiến trúc RAG hiện đại — mỗi chương 1 chủ đề, nhiều bài, khuôn: nguyên lý → hiện thực trong THE SOURCE → khi nào chọn. Góc khác biệt: mọi chương đối chiếu hệ thống production thật (~1.300 nguồn, Hybrid GraphRAG + Agentic Verifier), không review paper suông. Chỉ thị TB 09/12: bản in sách dùng TIẾNG ANH — bài lấy bản gốc EN, chương đặt tên EN."

const PSYCH_DESCRIPTION =
  "Tập hợp 13 chương nơi tâm lý học gặp machine learning: từ quy tắc Hebb đến backpropagation, học củng cố và học tăng cường, attention của Transformer, RLHF, digital phenotyping, mạng triệu chứng, lý thuyết tâm trí của LLM, silicon sampling, cognitive offloading, đo LLM bằng trắc nghiệm học (IRT), algorithm aversion."

const RAG_CODES = [
  "RAGS-00", "RAGS-01", "RAGS-02", "RAGS-03", "RAGS-04", "RAGS-05", "RAGS-06",
  "RAGS-07", "RAGS-08", "RAGS-09", "RAGS-10", "RAGS-11", "RAGS-12",
]

// Thứ tự đúng theo scripts/insert-psych-charters.ts
const PSYCH_CODES = [
  "CSS-2026-11-2", // Hebb → backpropagation
  "CSS-2026-11-3", // Học củng cố & học tăng cường
  "CSS-2026-11-4", // Attention của Transformer
  "CSS-2026-11-5", // RLHF
  "HEALTH-2026-11", // Digital phenotyping
  "HEALTH-2026-11-2", // Lời nói phòng trị liệu × NLP
  "HEALTH-2026-11-3", // Mô hình dự báo lâm sàng
  "CAUSAL-2026-11-2", // Mạng triệu chứng
  "CSS-2026-12-2", // Lý thuyết tâm trí của LLM
  "CSS-2026-12-3", // Silicon sampling
  "EDU-2026-11", // Cognitive offloading
  "AUDIT-2026-11", // Đo LLM bằng IRT
  "CSS-2026-12-4", // Tin máy hơn người
]

async function attachBook(opts: {
  slug: string
  title: string
  subtitle: string
  description: string
  domain: string
  codes: string[]
  lang?: string
  author?: string
}) {
  const book = await db.book.upsert({
    where: { slug: opts.slug },
    update: {
      title: opts.title,
      subtitle: opts.subtitle,
      description: opts.description,
      domain: opts.domain,
      ...(opts.lang ? { lang: opts.lang } : {}),
      ...(opts.author ? { author: opts.author } : {}),
    },
    create: {
      slug: opts.slug,
      title: opts.title,
      subtitle: opts.subtitle,
      description: opts.description,
      domain: opts.domain,
      coverImage: `/images/books/${opts.slug}.png`,
      ...(opts.lang ? { lang: opts.lang } : {}),
      ...(opts.author ? { author: opts.author } : {}),
    },
  })
  let linked = 0
  for (let i = 0; i < opts.codes.length; i++) {
    const code = opts.codes[i]
    const res = await db.project.updateMany({
      where: { code },
      data: { bookId: book.id, chapterOrder: i },
    })
    if (res.count === 0) console.log(`  ⚠ không tìm thấy charter ${code} — bỏ qua`)
    else linked++
  }
  console.log(`✓ Sách "${opts.title}" (${book.id}) — gán ${linked}/${opts.codes.length} chương`)
}

async function main() {
  await attachBook({
    slug: RAG_SLUG,
    title: "A Map of Modern RAG Systems",
    subtitle:
      "Nine chapters from naive RAG to agentic and security: HyDE, RRF, Contextual Retrieval, RAPTOR, HippoRAG, Self-RAG, CRAG, Adaptive-RAG, FLARE, LongRAG, RAGAS, corpus poisoning…",
    description: RAG_DESCRIPTION,
    domain: "formal",
    codes: RAG_CODES,
    lang: "en", // TB 09/12 — bản in sách dùng tiếng Anh (bài lấy bản gốc EN)
    author: "Nguyễn Quốc Việt", // TB 09/12 — tên tác giả trên bìa
  })
  await attachBook({
    slug: PSYCH_SLUG,
    title: "Tâm lý học × Machine Learning",
    subtitle: "13 chương — từ Hebb, Skinner đến attention, RLHF và digital phenotyping",
    description: PSYCH_DESCRIPTION,
    domain: "social",
    codes: PSYCH_CODES,
  })
  // Bảo hiểm idempotent: các charter ngoài danh sách mà trước đó gắn nhầm vào sách → gỡ
  const keep = new Set([...RAG_CODES, ...PSYCH_CODES])
  const stray = await db.project.findMany({
    where: { bookId: { not: null }, code: { notIn: [...keep] } },
    select: { id: true, code: true, bookId: true },
  })
  for (const p of stray) {
    await db.project.update({ where: { id: p.id }, data: { bookId: null, chapterOrder: null } })
    console.log(`↺ gỡ ${p.code} khỏi sách (không thuộc danh sách chương)`)
  }
  const books = await db.book.findMany({ include: { _count: { select: { projects: true } } } })
  for (const b of books) console.log(`— ${b.slug}: ${b._count.projects} chương`)
  console.log("XONG.")
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
