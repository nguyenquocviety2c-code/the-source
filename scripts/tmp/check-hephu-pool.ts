import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const g1 = await db.project.findMany({
  where: { status: "pending_gate1" },
  select: { code: true, title: true, charterNote: true, createdAt: true, scopeIn: true },
  orderBy: { createdAt: "desc" },
  take: 40,
});
console.log("pending_gate1 recent:", g1.length);
for (const p of g1.slice(0, 25)) {
  const isHeph = /hệ phụ|he phu|supplement|bổ trợ/i.test(p.charterNote + p.scopeIn + p.title);
  console.log("-", p.code, isHeph ? "[HỆ PHỤ?]" : "", "|", p.title.slice(0, 70));
}
await db.$disconnect();
process.exit(0);
