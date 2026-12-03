import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const slug = "how-raptors-recursive-summarization-tree-enhances-rags-synthesis-capabilities";
const a = await db.article.findUnique({ where: { slug }, select: { id: true } });
const scheds = await db.publishSchedule.findMany({ where: { articleId: a!.id } });
console.log(JSON.stringify(scheds, null, 2));
await db.$disconnect();
process.exit(0);
