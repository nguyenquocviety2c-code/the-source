import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const slug = "how-raptors-recursive-summarization-tree-enhances-rags-synthesis-capabilities";
const a = await db.article.findUnique({ where: { slug } });
const s = a as any;
// dump any publish-related json fields
const keys = Object.keys(s || {});
const interesting = keys.filter(k => /blog|publish|platform|published|live|url/i.test(k));
for (const k of interesting) console.log(k, ":", JSON.stringify(s[k]).slice(0, 500));
console.log("publishedAt:", s.publishedAt, "platform:", s.platform);
// settings may hold live url
console.log("settings:", JSON.stringify(s.settings)?.slice(0, 800));
await db.$disconnect();
process.exit(0);
