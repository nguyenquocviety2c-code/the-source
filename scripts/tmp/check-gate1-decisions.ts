import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
// recent gate-1 approvals
const decisions = await db.gateDecision.findMany({
  where: { gate: 1, decision: "approve" },
  orderBy: { decidedAt: "desc" },
  take: 12,
});
const projIds = decisions.map(d => d.entityId);
const projs = await db.project.findMany({
  where: { id: { in: projIds } },
  select: { id: true, code: true, title: true, status: true },
});
const map = new Map(projs.map(p => [p.id, p]));
console.log("=== 12 Gate-1 approve gần nhất ===");
for (const d of decisions) {
  const p = map.get(d.entityId);
  console.log("-", d.decidedAt?.toISOString?.() || d.decidedAt, "|", p?.code || "?", "|", p?.status || "?", "|", (p?.title || "?").slice(0, 55));
}
// 10 hệ phụ còn lại pending_gate1 — trạng thái GateDecision
const pool = ["IDEA-2026-11-135","IDEA-2026-11-136","IDEA-2026-11-137","IDEA-2026-11-139","IDEA-2026-11-140","IDEA-2026-11-141","IDEA-2026-11-142","IDEA-2026-11-143","IDEA-2026-11-144","IDEA-2026-11-146"];
const poolProjs = await db.project.findMany({ where: { code: { in: pool } }, select: { id: true, code: true, status: true, title: true } });
console.log("=== Pool 10 hệ phụ pending_gate1 ===");
for (const p of poolProjs) console.log("-", p.code, "|", p.status, "|", p.title.slice(0, 60));
await db.$disconnect();
process.exit(0);
