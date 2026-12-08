// FIX ĐƯỜNG NẮT cho bài a2 DSPy (142 — 7352e466…): lần rewrite a4 LLM trả claims toàn
// citationNo=1 (không khớp marker [1]-[10] trong text) → factcheck ghép 10 claim vào
// 1 nguồn (2 cảnh báo). Xử lý: rebuild ArticleSource bằng salvageClaimsFromMarkers
// (hàm chuẩn của app) + pool của đúng lượt a4, rồi chạy thẳng chuỗi
// factcheck → editorialReview → illustrate → pending_gate2 + gate2 pending + autoVI
// — chính finishArticleChain, gọi tay vì POST research sẽ rewrite bài (xoá fix).
// QUY TẮC a: KHÔNG tự duyệt Cổng 2 — bài dừng ở pending_gate2 chờ TB.
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-142-salvage.ts)
import { db } from "../../src/lib/db"
import { salvageClaimsFromMarkers } from "../../src/lib/agents/writer"
import { factCheckArticle } from "../../src/lib/agents/factcheck"
import { editorialReview } from "../../src/lib/agents/reviewers"
import { illustrateArticle } from "../../src/lib/agents/illustrator"
import { startViTranslationJob } from "../../src/lib/translate-job"
import { randomUUID } from "crypto"

const AID = "7352e466-d8f4-472d-ad6a-0ef9470876db"
const JOB_A4 = "f89b4284-e5b7-4544-830d-e20d0232a066"

async function main() {
  // 1) pool của lượt a4 (collect step output — thứ tự là chỉ số citation)
  const job = await db.job.findUnique({ where: { id: JOB_A4 }, include: { steps: true } })
  const collectStep = job?.steps.find((s) => s.name === "research:collect_sources")
  const pool = ((collectStep?.output as Record<string, unknown> | null)?.sources ?? []) as { sourceId: string; title?: string }[]
  if (pool.length < 3) throw new Error(`pool a4 không đọc được (${pool.length})`)
  console.log(`pool a4: ${pool.length} nguồn · [1] = ${pool[0]?.title?.slice(0, 60)}`)

  // 2) salvage claims từ marker [n] trong text
  const a = await db.article.findUnique({ where: { id: AID } })
  const claims = salvageClaimsFromMarkers(a?.contentMd ?? "", pool.length)
  if (claims.length < 3) throw new Error(`salvage chỉ được ${claims.length} claim`)
  console.log(`salvage: ${claims.length} claim · citationNos ${claims.map((c) => c.citationNo).join(",")}`)

  // 3) rebuild ArticleSource
  await db.articleSource.deleteMany({ where: { articleId: AID } })
  for (const c of claims) {
    const src = pool[c.citationNo - 1]
    if (!src) continue
    await db.articleSource.create({
      data: {
        id: randomUUID(),
        articleId: AID,
        sourceId: src.sourceId,
        citationNo: c.citationNo,
        claimText: c.claimText.slice(0, 500),
        roleInArg: (c.roleInArg || "").slice(0, 200),
      },
    })
  }
  const rows = await db.articleSource.findMany({ where: { articleId: AID } })
  console.log(`rebuild xong: ${rows.length} hàng · ${new Set(rows.map((r) => r.sourceId)).size} nguồn khác nhau`)

  // 4) factcheck (cơ khí) — đúng ngưỡng pipeline: 0 fail · <2 cảnh báo · avgSupport ≥ 0.3
  const fc = await factCheckArticle(AID)
  const withSupport = fc.checks.filter((c) => c.support > 0)
  const avgSupport = withSupport.length ? withSupport.reduce((s, c) => s + c.support, 0) / withSupport.length : null
  console.log(`factcheck: ${fc.failed} fail · ${fc.warned} cảnh báo · avgSupport ${avgSupport?.toFixed(2) ?? "—"}`)
  for (const c of fc.checks) if (c.status !== "pass") console.log(`  ${c.status === "warn" ? "⚠" : "✗"} [${c.citationNo}] ${c.note} · cosine ${c.support}`)
  if (fc.failed > 0 || fc.warned >= 2 || (avgSupport !== null && avgSupport < 0.3)) {
    await db.article.update({ where: { id: AID }, data: { status: "revision" } })
    console.log("→ vẫn dưới ngưỡng — giữ revision, dừng (không ép)")
    return
  }
  await db.article.update({ where: { id: AID }, data: { status: "citation_checked" } })

  // 5) editorial review (3 reviewer)
  const rev = await editorialReview(AID, fc)
  await db.article.update({ where: { id: AID }, data: { status: "board_review" } })
  for (const r of rev.reviews) console.log(`  review ${r.reviewer}: ${r.total} · ${r.verdict ? "ĐẠT" : "GÁC"}`)
  console.log(`board: avg ${rev.avg} · ${rev.pass ? "ĐỒNG THUẬN" : "KHÔNG đồng thuận"}`)
  if (!rev.pass) {
    await db.article.update({ where: { id: AID }, data: { status: "revision" } })
    console.log("→ reviewer gác — giữ revision, dừng (không ép)")
    return
  }

  // 6) gate2_package: minh hoạ (best-effort) → pending_gate2 + hàng cổng + autoVI
  let illusNote = ""
  try {
    const illus = await illustrateArticle(AID)
    illusNote = ` · ${illus.embedded} ảnh minh hoạ`
  } catch (e) {
    illusNote = ` · illustrator bỏ qua: ${(e as Error).message.slice(0, 60)}`
  }
  await db.article.update({ where: { id: AID }, data: { status: "pending_gate2" } })
  const existing = await db.gateDecision.findFirst({
    where: { gate: 2, entityId: AID, decision: "pending" },
    orderBy: { createdAt: "desc" },
  })
  const note = `Đóng gói bởi agent (fix salvage claim) — avg ${rev.avg}/10${illusNote}`
  if (existing) await db.gateDecision.update({ where: { id: existing.id }, data: { note } })
  else await db.gateDecision.create({ data: { id: randomUUID(), gate: 2, entityId: AID, decision: "pending", note } })
  let autoVi = "?"
  try {
    autoVi = await startViTranslationJob(AID)
  } catch (e) {
    autoVi = `lỗi: ${(e as Error).message.slice(0, 80)}`
  }
  console.log(`✓ ĐẾN CỔNG 2 — avg ${rev.avg} · autoVi ${autoVi} — chờ TB duyệt tay`)
}
main().finally(() => db.$disconnect())
