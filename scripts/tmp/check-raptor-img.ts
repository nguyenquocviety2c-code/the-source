import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const slug = "how-raptors-recursive-summarization-tree-enhances-rags-synthesis-capabilities";
const a = await db.article.findUnique({
  where: { slug },
  select: {
    id: true, title: true, slug: true, status: true, lang: true,
    githubPath: true, 
    updatedAt: true,
  } as any,
}).catch(async () => {
  // coverImage may not exist in select — fallback
  return db.article.findUnique({
    where: { slug },
    select: { id: true, title: true, slug: true, status: true, lang: true, githubPath: true, updatedAt: true },
  });
});
console.log(JSON.stringify(a, null, 2));
// check image lines in contentMd
const full = await db.article.findUnique({ where: { slug }, select: { contentMd: true, contentVi: true } });
const imgEn = (full?.contentMd || "").match(/!\[[^\]]*\]\([^)]*\)/g) || [];
const imgVi = (full?.contentVi || "").match(/!\[[^\]]*\]\([^)]*\)/g) || [];
console.log("EN images:", JSON.stringify(imgEn));
console.log("VI images:", JSON.stringify(imgVi));
await db.$disconnect();
process.exit(0);
