// RÀ SOÁT CHỈ-ĐỌC (04/12): trạng thái 21 hệ phụ + hàng chờ Cổng 2 + bài Pre-Modern
// Chạy: (unset DATABASE_URL; bun scripts/tmp/status-21.ts)
import { db } from "../../src/lib/db"

const BOOK_ID = "a80a893f-bb71-49fa-8343-dc973a5d2a35"
const PREMODERN_ID = "f343bb6b-262a-4efb-85cf-b0b43ed7c001"

// 21 hệ phụ — tên hiển thị gắn với charter
const HE_PHU: { code: string; name: string }[] = [
  { code: "IDEA-2026-12-1", name: "RAPTOR — cây tóm tắt đệ quy" },
  { code: "IDEA-2026-12-2", name: "CRAG — corrective RAG" },
  { code: "IDEA-2026-12-3", name: "ColPali/ColQwen — vision late interaction" },
  { code: "IDEA-2026-12-4", name: "RankGPT/RankLLaMA — LLM listwise rerank" },
  { code: "IDEA-2026-12-5", name: "Contextual Retrieval — Anthropic" },
  { code: "IDEA-2026-12-6", name: "RAFT — fine-tune chịu nhiễu" },
  { code: "IDEA-2026-12-7", name: "MemoRAG/LongRAG — đơn vị dài" },
  { code: "IDEA-2026-11-133", name: "DRAGIN — khi nào retrieve giữa chừng" },
  { code: "IDEA-2026-11-134", name: "Speculative RAG + ITER-RETGEN" },
  { code: "IDEA-2026-11-135", name: "Search-o1 — pause-reason-search-resume" },
  { code: "IDEA-2026-11-136", name: "Step-back prompting" },
  { code: "IDEA-2026-11-137", name: "SiReRAG — đa hạt + semantic triple" },
  { code: "IDEA-2026-11-138", name: "StructRAG — router cấu trúc theo câu hỏi" },
  { code: "IDEA-2026-11-139", name: "KAPING/GNN-RAG/SubgraphRAG — subgraph GNN" },
  { code: "IDEA-2026-11-140", name: "HippoRAG 2 — continual learning" },
  { code: "IDEA-2026-11-141", name: "Proposition retrieval (Dense X/PROPS)" },
  { code: "IDEA-2026-11-142", name: "DSPy — compile theo metric" },
  { code: "IDEA-2026-11-143", name: "GPTCache — semantic caching" },
  { code: "IDEA-2026-11-144", name: "Tự xây vs LlamaIndex/LangGraph/Haystack" },
  { code: "IDEA-2026-11-145", name: "Tiền sử RAG 2020–2022 (Lewis/REALM/FiD/RETRO)" },
  { code: "IDEA-2026-11-146", name: "Self-Ask/ReAct — phân rã + hành động" },
]

async function main() {
  console.log(`=== RÀ SOÁT ${new Date().toISOString()} ===\n`)

  // 1) 21 hệ phụ theo trạng thái
  console.log("─── 21 HỆ PHỤ ───")
  const ps = await db.project.findMany({
    where: { code: { in: HE_PHU.map((h) => h.code) } },
    include: { articles: { where: { lang: "en" } }, chapter: { select: { order: true, title: true } } },
  })
  const byCode = new Map(ps.map((p) => [p.code, p]))
  for (const h of HE_PHU) {
    const p = byCode.get(h.code)
    if (!p) {
      console.log(`  ${h.code.padEnd(20)} ✗ KHÔNG TÌM THẤY — ${h.name}`)
      continue
    }
    const en = p.articles[0]
    const art = en ? `${en.status} · ${en.wordCount ?? "?"} từ${en.contentVi ? " · VI✓" : " · VI✗"}` : "chưa có bài"
    console.log(`  ${h.code.padEnd(20)} ${p.status.padEnd(14)} ch${p.chapter?.order ?? "?"} | ${art} | ${h.name}`)
  }

  // 2) Job research đang chạy / mới đóng
  console.log("\n─── JOB RESEARCH (5 mới nhất toàn app) ───")
  const jobs = await db.job.findMany({
    where: { jobType: "research" },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, status: true, projectId: true, createdAt: true, finishedAt: true },
  })
  for (const j of jobs) {
    const p = j.projectId ? await db.project.findUnique({ where: { id: j.projectId }, select: { code: true } }) : null
    console.log(`  ${p?.code ?? "?"} | ${j.status} | tạo ${j.createdAt.toISOString()} | đóng ${j.finishedAt?.toISOString() ?? "—"}`)
  }

  // 3) Hàng chờ Cổng 2 toàn app (bài EN gốc)
  console.log("\n─── CỔNG 2 CHỜ TB DUYỆT (pending_gate2) ───")
  const g2 = await db.article.findMany({
    where: { status: "pending_gate2", parentArticleId: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, wordCount: true, contentVi: true, project: { select: { code: true } }, chapter: { select: { order: true } } },
  })
  for (const a of g2) {
    console.log(`  ${a.project?.code ?? "—"} ch${a.chapter?.order ?? "?"} | ${a.wordCount ?? "?"} từ${a.contentVi ? " · VI✓" : " · VI✗"} | ${a.title.slice(0, 75)}`)
  }
  console.log(`  → tổng ${g2.length} bài chờ Cổng 2`)

  // 4) Bài Pre-Modern — References + Phụ lục đã khôi phục chưa?
  console.log("\n─── BÀI PRE-MODERN (145) ───")
  const pm = await db.article.findUnique({ where: { id: PREMODERN_ID }, select: { contentMd: true, contentVi: true, wordCount: true, status: true } })
  if (pm) {
    const en = pm.contentMd ?? ""
    const vi = pm.contentVi ?? ""
    console.log(`  status ${pm.status} · ${pm.wordCount} từ · EN ${en.length} ký tự · VI ${vi.length} ký tự`)
    console.log(`  EN có '## References': ${/^##\s+References\b/m.test(en)} | EN có '## Research Appendix': ${/^##\s+Research Appendix\b/m.test(en)}`)
    console.log(`  VI có '## Nguồn tham khảo': ${/^##\s+Nguồn tham khảo\b/m.test(vi)} | VI có '## Phụ lục nghiên cứu': ${/^##\s+Phụ lục nghiên cứu\b/m.test(vi)}`)
    console.log(`  EN headings cuối: ${en.split("\n").filter((l) => l.startsWith("#")).slice(-3).join(" | ")}`)
  } else {
    console.log("  ✗ không tìm thấy bài")
  }

  // 5) Bài đã có trong sách (theo chương) — để đối chiếu trùng lặp
  console.log("\n─── BÀI TRONG SÁCH (theo chương, mọi trạng thái) ───")
  const arts = await db.article.findMany({
    where: { chapterId: { not: null }, lang: "en", parentArticleId: null },
    include: { chapter: { select: { order: true, title: true, bookId: true } } },
  })
  const bookArts = arts.filter((a) => a.chapter?.bookId === BOOK_ID)
  const byCh: Record<string, string[]> = {}
  for (const a of bookArts) {
    const k = `ch${a.chapter!.order} ${a.chapter!.title}`
    ;(byCh[k] ??= []).push(`[${a.status}] ${a.title.slice(0, 60)}`)
  }
  for (const k of Object.keys(byCh).sort((x, y) => Number(x.match(/ch(\d+)/)?.[1] ?? 0) - Number(y.match(/ch(\d+)/)?.[1] ?? 0))) {
    console.log(`\n  ${k} — ${byCh[k].length} bài:`)
    for (const it of byCh[k]) console.log(`    ${it}`)
  }
  console.log(`\n  → tổng ${bookArts.length} bài EN đã gán chương trong sách`)
}

main()
  .catch((e) => {
    console.error("LỖI:", e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
