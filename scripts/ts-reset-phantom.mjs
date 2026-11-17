import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const PID = "156d5b59-2c57-4961-8bac-41c56b832eac"; // RAGS-00
const before = await p.$queryRawUnsafe(`SELECT "llmUsed","llmBudget" FROM "Project" WHERE id='${PID}'`);
const r = await p.$executeRawUnsafe(`UPDATE "Project" SET "llmUsed" = 40 WHERE id='${PID}' AND "llmUsed" = 45`);
const after = await p.$queryRawUnsafe(`SELECT "llmUsed" FROM "Project" WHERE id='${PID}'`);
console.log(`RAGS-00 llmUsed: ${before[0].llmUsed} → ${after[0].llmUsed} (rows=${r}; bỏ 5 lệnh đếm oan từ các lần thử thất bại)`);
const a = await p.$queryRawUnsafe(`SELECT id, slug, title FROM "Article" WHERE status='pending_gate2' AND "projectId"='${PID}'`);
console.log("ARTICLE_ID=" + a[0].id);
console.log("ARTICLE=" + a[0].title);
const live = await p.$queryRawUnsafe(`SELECT slug, "contentMd" FROM "Article" WHERE slug='the-evolution-of-pipeline-rag-from-text-chunks-to-multimodal-knowledge-graphs-vi'`);
if (live.length) {
  const md = live[0].contentMd;
  const i = md.indexOf("\u9c9c");
  if (i >= 0) console.log("Vị trí ký tự \u9c9c trong bài live: …" + md.slice(Math.max(0, i - 90), i + 90).replace(/\n/g, " ") + "…");
}
await p.$disconnect();
