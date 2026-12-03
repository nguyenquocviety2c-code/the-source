import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
// the 5 fixed Gate 2 articles + hệ phụ batch
const slugs = ["listwise", "speculative", "structrag", "dragin", "flare"];
const arts = await db.article.findMany({
  where: { status: { not: "published" } },
  select: { title: true, slug: true, status: true, updatedAt: true, lang: true },
  orderBy: { updatedAt: "desc" },
  take: 25,
});
console.log("=== bài non-published mới cập nhật ===");
for (const a of arts) console.log("-", a.status, "|", a.lang, "|", a.title.slice(0, 85));
await db.$disconnect();
process.exit(0);
