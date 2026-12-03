import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const rafts = await db.project.findMany({
  where: { OR: [{ title: { contains: "RAFT" } }, { scopeIn: { contains: "RAFT" } }] },
  select: { code: true, title: true, status: true, createdAt: true },
});
console.log("=== RAFT ===");
for (const p of rafts) console.log("-", p.code, "|", p.status, "|", p.title.slice(0, 80));
const dec = await db.project.findMany({
  where: { code: { contains: "IDEA-2026-12" } },
  select: { code: true, title: true, status: true, createdAt: true },
  orderBy: { code: "asc" },
});
console.log("=== IDEA-2026-12-* ===");
for (const p of dec) console.log("-", p.code, "|", p.status, "|", p.title.slice(0, 80));
await db.$disconnect();
process.exit(0);
