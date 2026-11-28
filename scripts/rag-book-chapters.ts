// THE SOURCE — BACKFILL CHƯƠNG SÁCH (29/11/2026 · TB chỉ thị)
// Chạy: (set -a; source .env; set +a; bun scripts/rag-book-chapters.ts)
//
// TB yêu cầu: dự án "Bản đồ các hệ thống RAG hiện đại" cần CHIA LẠI THÀNH CÁC
// CHƯƠNG CHỦ ĐỀ — bài viết nào phù hợp chương nào thì cập nhật thẳng vào chương
// đấy (một chương gom NHIỀU bài; khi đủ tích luỹ mới bước vào biên tập). Cổng 1
// vẫn còn đề tài RAG và module Ý tưởng có ~98 ý tưởng RAG/đồ thị tri thức chờ
// phê duyệt → các chương thiết kế mở, đón bài tương lai.
//
// Việc của script (IDEMPOTENT — chạy nhiều lần không sinh trùng):
//  1. Sách RAG: dựng 8 chương chủ đề + gán thẳng các bài hiện có vào chương
//     phù hợp (map theo charter code RAGS-xx). Ghi lại mô tả sách mới.
//  2. Các sách khác (vd "Tâm lý học × Machine Learning"): chuyển 1:1 charter →
//     chương (giữ thứ tự chapterOrder của charter), gán bài tốt nhất mỗi charter.
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

// Bài "tốt nhất" đứng trước: đã xuất bản > chờ duyệt > đang viết > từ chối
const STATUS_RANK: Record<string, number> = {
  published: 0,
  scheduled: 1,
  approved: 2,
  pending_gate2: 3,
  board_review: 4,
  citation_checked: 5,
  draft: 6,
  revision: 7,
  rejected: 8,
}

// ── Định nghĩa 8 chương chủ đề của sách RAG ────────────────────────────────
// `charters`: charter code được GÁN BÀI vào chương (có bài → gán hết bài
// non-rejected). Chương vẫn nhận bài mới sau này bất kể xuất phát từ charter nào.
const RAG_CHAPTERS: { title: string; description: string; charters: string[] }[] = [
  {
    title: "Bản đồ tiến hoá RAG",
    description:
      "Chương mở đầu: tiến hoá từ naive RAG đến modular/advanced, bức tranh tổng thể trước khi vào từng hệ. Đón thêm bài tổng quan, phân loại, khảo sát tiến hoá kiến trúc RAG.",
    charters: ["RAGS-00"],
  },
  {
    title: "Biến đổi truy vấn — sửa ở đầu vào",
    description:
      "HyDE, Query2doc và họ hàng: biến câu hỏi thành tài liệu giả, mở rộng/viết lại truy vấn trước khi retrieval. Đón thêm bài về query decomposition, step-back prompting, query rewriting.",
    charters: ["RAGS-01"],
  },
  {
    title: "Fusion & Rerank — hợp nhất nhiều luồng retrieval",
    description:
      "RRF và họ rerank: gộp dense/sparse/multi-query bằng công thức 60 năm tuổi; rerankers, learning-to-rank, weighted RRF, cross-modal RRF, late fusion. Nhiều ý tưởng đang chờ thuộc chương này.",
    charters: ["RAGS-02"],
  },
  {
    title: "Đơn vị retrieval & nhúng ngữ cảnh",
    description:
      "Chunking và đơn vị retrieval phi truyền thống: document-level, contextual retrieval và bài toán re-embed toàn kho. Đón thêm bài về chunking strategies, late chunking, multimodal units.",
    charters: ["RAGS-03", "RAGS-11"],
  },
  {
    title: "Cây tóm tắt & đồ thị tri thức",
    description:
      "Tổ chức tri thức phân cấp: RAPTOR cây tóm tắt, HippoRAG với Personalized PageRank, GraphRAG và xây knowledge graph tự động từ tài liệu phi cấu trúc. Chương đón phần lớn ý tưởng đồ thị tri thức đang chờ.",
    charters: ["RAGS-04", "RAGS-05"],
  },
  {
    title: "Tự phản tư & sửa lỗi retrieval",
    description:
      "Khi retrieval sai, sửa ở đâu: Self-RAG reflection token, CRAG corrective loop, conflict resolution kiểu TruthfulRAG, phát hiện ảo giác. Đón thêm bài về confidence calibration và hallucination detection.",
    charters: ["RAGS-06", "RAGS-07"],
  },
  {
    title: "Router, retrieve chủ động & Agentic RAG",
    description:
      "Router câu hỏi (Adaptive-RAG), đo độ tự tin ngay khi đang viết (FLARE, IRCoT), agent tìm kiếm sâu (Deep Research) và bài toán ngân sách của viện một người. Đón thêm bài về agentic retrieval, multi-hop, adaptive depth.",
    charters: ["RAGS-10", "RAGS-08", "RAGS-09"],
  },
  {
    title: "Đo lường RAG — RAGAS, golden set & LLM-as-judge",
    description:
      "Đánh giá hệ RAG: RAGAS, ARES, tự xây golden set, bias của LLM-as-judge. Đón thêm bài về metrics, eval frameworks, regression testing cho retrieval.",
    charters: ["RAGS-12"],
  },
]

const RAG_BOOK_DESC =
  "Cuốn sách gom toàn bộ bài viết về kiến trúc RAG của toà soạn thành bản đồ các hệ thống hiện đại, chia 8 chương chủ đề: bản đồ tiến hoá, biến đổi truy vấn, fusion & rerank, đơn vị retrieval & nhúng ngữ cảnh, cây tóm tắt & đồ thị tri thức, tự phản tư & sửa lỗi, router & agentic RAG, đo lường. Khuôn mỗi bài giữ nguyên: nguyên lý → hiện thực trong THE SOURCE → khi nào chọn; mọi chương đối chiếu hệ thống production. Bài viết phù hợp chương nào được gán thẳng vào chương đó — Cổng 1 và module Ý tưởng vẫn còn nhiều đề tài RAG/đồ thị tri thức chờ phê duyệt; khi số lượng tích luỹ đủ sẽ bước vào giai đoạn biên tập."

async function bestArticleFirst(projectId: string) {
  const arts = await db.article.findMany({
    where: { projectId, parentArticleId: null, status: { not: "rejected" } },
    orderBy: { createdAt: "desc" },
  })
  return arts.sort((a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9))
}

// ── 1) Sách RAG: dựng 8 chương chủ đề + gán bài ───────────────────────────
async function rebuildRagBook() {
  const book = await db.book.findFirst({ where: { slug: "ban-do-cac-he-thong-rag-hien-dai" } })
  if (!book) {
    console.log("· Sách RAG chưa tồn tại — bỏ qua")
    return
  }
  const existing = await db.chapter.count({ where: { bookId: book.id } })
  if (existing > 0) {
    console.log(`· Sách RAG đã có ${existing} chương — bỏ qua (idempotent)`)
    return
  }
  console.log("── Sách RAG: dựng 8 chương chủ đề ──")
  for (let i = 0; i < RAG_CHAPTERS.length; i++) {
    const def = RAG_CHAPTERS[i]
    const ch = await db.chapter.create({
      data: { bookId: book.id, title: def.title, description: def.description, order: i },
    })
    let order = 0
    let assigned = 0
    for (const code of def.charters) {
      const proj = await db.project.findFirst({ where: { code, bookId: book.id } })
      if (!proj) continue
      const arts = await bestArticleFirst(proj.id)
      for (const a of arts) {
        await db.article.update({
          where: { id: a.id },
          data: { chapterId: ch.id, chapterOrder: order++ },
        })
        assigned++
        console.log(`   Ch${i + 1} ← [${a.status}] ${a.title.slice(0, 60)} (${a.wordCount ?? "?"} từ)`)
      }
    }
    console.log(`   ✓ Chương ${i + 1}: "${def.title}" — ${assigned} bài`)
  }
  await db.book.update({ where: { id: book.id }, data: { description: RAG_BOOK_DESC } })
  console.log("   ✓ Cập nhật mô tả sách")
}

// ── 2) Các sách khác: chuyển 1:1 charter → chương ─────────────────────────
async function convertOtherBooks() {
  const books = await db.book.findMany({ include: { projects: true } })
  for (const b of books) {
    if (b.slug === "ban-do-cac-he-thong-rag-hien-dai") continue
    const existing = await db.chapter.count({ where: { bookId: b.id } })
    if (existing > 0) {
      console.log(`· "${b.title}" đã có ${existing} chương — bỏ qua (idempotent)`)
      continue
    }
    const projs = [...b.projects].sort(
      (x, y) => (x.chapterOrder ?? 999) - (y.chapterOrder ?? 999) || x.code.localeCompare(y.code),
    )
    console.log(`── "${b.title}": chuyển ${projs.length} charter → chương ──`)
    for (let i = 0; i < projs.length; i++) {
      const p = projs[i]
      const ch = await db.chapter.create({
        data: { bookId: b.id, title: p.title ?? p.code, order: i },
      })
      const arts = await bestArticleFirst(p.id)
      if (arts[0]) {
        await db.article.update({
          where: { id: arts[0].id },
          data: { chapterId: ch.id, chapterOrder: 0 },
        })
      }
      console.log(`   ✓ Ch${i + 1} ← ${p.code} ${arts[0] ? `[${arts[0].status}]` : "(chưa có bài)"}`)
    }
  }
}

async function main() {
  await rebuildRagBook()
  await convertOtherBooks()
  // Tổng kết
  const books = await db.book.findMany({ include: { chapters: { include: { articles: true } } } })
  console.log("\n── TỔNG KẾT ──")
  for (const b of books) {
    const words = b.chapters.flatMap((c) => c.articles).reduce((s, a) => s + (a.wordCount ?? 0), 0)
    console.log(`"${b.title}" — ${b.chapters.length} chương, tổng ${words.toLocaleString("vi-VN")} từ`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
