// Tra cứu IDEA-139/140 (charter + gate + settings) + liệt kê đề tài đã có để tránh trùng
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const projects = await db.project.findMany({
    where: { code: { in: ["IDEA-2026-11-139", "IDEA-2026-11-140"] } },
    include: {
      articles: { select: { id: true, slug: true, title: true, status: true } },
    },
  })
  const gates = await db.gateDecision.findMany({
    where: { entityId: { in: ["IDEA-2026-11-139", "IDEA-2026-11-140"] } },
  })
  for (const p of projects) {
    console.log("##########", p.code, "—", p.title)
    console.log("status:", p.status, "| domain:", p.domain, "| tier:", p.tier)
    console.log("researchQuestion:", (p.researchQuestion ?? "").slice(0, 400))
    console.log("scope:", (p.scope ?? "").slice(0, 500))
    console.log("keywords:", p.keywords)
    console.log("settings (angles):", p.settings ? JSON.stringify(p.settings).slice(0, 600) : "(chưa có)")
    console.log("gateDecisions:", gates.filter((g) => g.entityId === p.id || g.entityId === p.code).map((g) => `${g.gate}:${g.decision}${g.decidedAt ? "@" + g.decidedAt.toISOString().slice(0, 16) : "(chưa quyết)"}`).join(", "))
    console.log("articles:", p.articles.map((a) => `${a.status}:${a.title.slice(0, 40)}`).join(" | ") || "(chưa có bài)")
    console.log()
  }
  // Toàn cảnh: các đề tài đã có bài (published + pending_gate2) để tránh trùng
  const done = await db.article.findMany({
    where: { status: { in: ["published", "pending_gate2", "scheduled", "approved"] }, lang: "en" },
    select: { title: true, status: true, slug: true },
    orderBy: { createdAt: "desc" },
    take: 60,
  })
  console.log("===== ĐỀ TÀI ĐÃ CÓ BÀI (tránh trùng) —", done.length, "bài =====")
  for (const a of done) console.log(`  [${a.status}] ${a.title.slice(0, 85)}`)
  // Hệ phụ đang trong pipeline khác (draft/citation_checked/board_review)
  const wip = await db.article.findMany({
    where: { status: { in: ["draft", "citation_checked", "board_review"] }, lang: "en" },
    select: { title: true, status: true },
    take: 15,
  })
  console.log("===== ĐANG TRONG PIPELINE —", wip.length, "bài =====")
  for (const a of wip) console.log(`  [${a.status}] ${a.title.slice(0, 85)}`)
  await db.$disconnect()
}
main()
