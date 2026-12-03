import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
// recent published articles
const recent = await db.article.findMany({
  where: { status: "published" },
  orderBy: { publishedAt: "desc" },
  take: 8,
  select: { title: true, slug: true, publishedAt: true, chapterId: true },
});
console.log("=== 8 bài published mới nhất ===");
for (const a of recent) console.log("-", a.publishedAt?.toISOString?.() || a.publishedAt, "|", a.title.slice(0, 90));
const totalPub = await db.article.count({ where: { status: "published" } });
console.log("total published:", totalPub);
// gate1 pending count
const g1 = await db.project.count({ where: { status: "pending_gate1" } });
const rev = await db.project.count({ where: { status: "revision" } });
const writing = await db.project.count({ where: { status: { in: ["writing", "researching", "drafting"] } } });
console.log("pending_gate1:", g1, "| revision:", rev, "| writing-ish:", writing);
await db.$disconnect();
process.exit(0);
