import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
try {
  const s = await p.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "public"."Source"`);
  const n = await p.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "public"."GraphNode"`);
  const e = await p.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "public"."GraphEdge"`);
  const tl = await p.$queryRawUnsafe(`SELECT label FROM "public"."GraphNode" WHERE kind='DOMAIN' AND props->>'source'='nightly-consolidation' AND "createdAt" > now() - interval '2 hours' ORDER BY "createdAt" DESC LIMIT 6`);
  const job = await p.$queryRawUnsafe(`SELECT status FROM "public"."Job" WHERE id='7fa1e7f9-f09c-4c2c-b03f-f8a34b28183c'`);
  console.log("sources/nodes/edges:", s[0].n, "/", n[0].n, "/", e[0].n);
  console.log("theme DOMAIN mới:", tl.map(x=>x.label).filter(Boolean).join(" | ") || "(không thấy node mới)");
  console.log("job status:", job[0]?.status);
} catch(e){ console.error("ERR", e.message.slice(0,300)); } finally { await p.$disconnect(); }
