// THE SOURCE — Dọn lô bài trùng tạo bởi job research 07:57 ngày 15/11 (6 bài,
// nguồn gốc cùng 1 lần chạy tự động cho các đề tài ĐÃ CÓ BÀI ĐĂNG).
//
// TB yêu cầu (15/11/2026): "3 bài hiện có trong cổng 2 là các bài viết đã đăng
// rồi, hãy xóa cả 3 bài viết này đi" — 3 bài pending_gate2 ở Cổng 2 + 3 bài cùng
// lô chưa kịp tới Cổng 2 (2 revision do fact_check fail + 1 citation_checked,
// tối nay sẽ lên Cổng 2 nếu không dọn).
//
// An toàn:
//  · CHỈ xóa bài match ĐÚNG id trong danh sách + status thuộc nhóm chưa đăng
//    (pending_gate2/citation_checked/revision/draft/board_review) — tuyệt đối
//    không đụng bài published.
//  · Xóa kèm: GateDecision (gate 2), Review/PublishSchedule/ArticleSource/
//    ArticleMetric (cascade), MediaAsset R2, thư mục ảnh cover local.
//  · Đề tài có bài đã đăng → status "delivered" (BB 4.8) để pha RESEARCH không
//    tạo bản trùng mới đêm nay; E2E-V2 (đề tài kiểm thử) → "archived".
import { PrismaClient } from "@prisma/client"
import { existsSync, rmSync } from "node:fs"
import { join } from "node:path"

const db = new PrismaClient()

// 6 bài lô sáng 15/11 (id đầy đủ — không khớp thì script từ chối xóa)
const TARGETS = [
  { id: "3e69c907-49e3-4274-861c-bbad448bc044", why: "CSS-2026-11 a3 · bản trùng bài đã đăng 14/11 · đang chờ Cổng 2" },
  { id: "fd474d8f-a7c7-470b-9c4f-7e603e100c8f", why: "CSS-2026-12 a2 · bản trùng bài đã đăng 14/11 · đang chờ Cổng 2" },
  { id: "e4b25dcc-c87b-47b8-9b4e-19607e3e8840", why: "E2E-V2 a1 · bài kiểm thử E2E retrieval v2 · đang chờ Cổng 2" },
  { id: "020b13b8-1c9a-4f46-af90-b613c90b9a7d", why: "LABOR a2 · bản trùng cùng lô, sẽ lên Cổng 2 sau lần REVIEW tới" },
  { id: "49369f54-a54e-47c5-bed8-219a2f85e29c", why: "FAIR a2 · bản trùng cùng lô (revision do fact_check fail)" },
  { id: "4a7369b7-bcb3-42d4-b71d-9255108f7ab3", why: "CAUSAL a2 · bản trùng cùng lô (revision do fact_check fail)" },
]

const SAFE_STATUSES = new Set(["pending_gate2", "citation_checked", "revision", "draft", "board_review"])

async function main() {
  console.log("── DỌN LÔ BÀI TRÙNG 15/11 (theo chỉ thị TB) ──\n")

  for (const t of TARGETS) {
    const a = await db.article.findUnique({
      where: { id: t.id },
      include: { project: { select: { code: true } } },
    })
    if (!a) {
      console.log(`✗ ${t.id.slice(0, 8)} — KHÔNG TỒN TẠI (đã xóa trước đó?) — bỏ qua`)
      continue
    }
    if (a.status === "published" || a.publishedAt) {
      throw new Error(`AN TOÀN: ${a.id} (${a.slug}) là bài ĐÃ ĐĂNG — từ chối xóa. DỪNG TOÀN BỘ script.`)
    }
    if (!SAFE_STATUSES.has(a.status)) {
      throw new Error(`AN TOÀN: ${a.id} status=${a.status} ngoài danh sách cho phép — DỪNG TOÀN BỘ script.`)
    }
    console.log(`• XÓA [${a.status}] ${a.project?.code} — ${a.title.slice(0, 70)}`)
    console.log(`  lý do: ${t.why}`)

    // 1) GateDecision chờ duyệt tại Cổng 2 (badge hàng chờ)
    const gd = await db.gateDecision.deleteMany({ where: { gate: 2, entityId: a.id } })
    console.log(`  · GateDecision gate2: -${gd.count}`)

    // 2) MediaAsset trên R2 (blob orphan R2 vô hại, bản ghi DB phải sạch)
    const ma = await db.mediaAsset.deleteMany({ where: { r2Key: { startsWith: `articles/${a.id}/` } } })
    console.log(`  · MediaAsset: -${ma.count}`)

    // 3) Article — cascade: Review, PublishSchedule, ArticleSource, ArticleMetric
    await db.article.delete({ where: { id: a.id } })

    // 4) Ảnh cover local (public/images/articles/{slug}/)
    const dir = join(process.cwd(), "public", "images", "articles", a.slug)
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true })
      console.log(`  · cover local: đã xóa ${dir}`)
    }
    console.log(`  ✓ xóa xong\n`)
  }

  // Đề tài đã có bài đăng → delivered (chặn RESEARCH tạo bản trùng mới);
  // E2E-V2 là đề tài kiểm thử → archived
  console.log("── ĐÓNG VÒNG ĐỜI ĐỀ TÀI ──")
  const deliver = ["CSS-2026-11", "CSS-2026-12", "LABOR-2026-11", "FAIR-2026-11", "CAUSAL-2026-11"]
  for (const code of deliver) {
    const p = await db.project.findUnique({ where: { code }, select: { id: true, status: true, _count: { select: { articles: true } } } })
    if (!p) continue
    await db.project.update({ where: { id: p.id }, data: { status: "delivered" } })
    console.log(`• ${code}: ${p.status} → delivered (bài=${p._count.articles})`)
  }
  const e2e = await db.project.findUnique({ where: { code: "E2E-V2-2026-11" }, select: { id: true, status: true } })
  if (e2e) {
    await db.project.update({ where: { id: e2e.id }, data: { status: "archived" } })
    console.log(`• E2E-V2-2026-11: ${e2e.status} → archived (đề tài kiểm thử E2E)`)
  }

  // Tổng kết
  const remain = await db.article.groupBy({ by: ["status"], _count: { _all: true } })
  console.log("\n── CÒN LẠI SAU DỌN ──")
  for (const g of remain) console.log(`${g.status}: ${g._count._all}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
