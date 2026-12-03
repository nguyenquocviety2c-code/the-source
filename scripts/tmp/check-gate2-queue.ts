import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const projects = await db.project.findMany({
  where: { status: "pending_gate2" },
  select: { code: true, title: true, status: true, createdAt: true, domain: true },
  orderBy: { createdAt: "asc" },
});
console.log("pending_gate2 count:", projects.length);
for (const p of projects) console.log("-", p.code, "|", p.title.slice(0, 110));
// also published articles count in book
const book = await db.book.findFirst({ where: { slug: { contains: "rag" } }, select: { id: true, title: true } });
const chapters = await db.chapter.findMany({ where: { bookId: book?.id }, select: { id: true, title: true } });
const chapIds = chapters.map(c => c.id);
const published = await db.article.count({ where: { status: "published", chapterId: { in: chapIds } } });
console.log("book:", book?.title, "| chapters:", chapters.length, "| published articles:", published);
await db.$disconnect();
process.exit(0);
