import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const arts = await db.article.findMany({
  where: { status: "pending_gate2" },
  select: { title: true, slug: true, project: { select: { code: true, charterNote: true, createdAt: true } } },
  orderBy: { updatedAt: "desc" },
});
for (const a of arts) {
  console.log("-", a.project?.code, "|", a.title.slice(0, 60));
  const note = (a.project?.charterNote || "").slice(0, 150);
  if (note) console.log("   note:", note);
}
await db.$disconnect();
process.exit(0);
