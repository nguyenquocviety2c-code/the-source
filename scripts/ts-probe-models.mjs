// ts-probe-models.mjs — (1) gateway có tôn trọng tham số model không?
// (2) quét ký tự CJK (Hán) rò rỉ trong các bản dịch VI đã đăng + cache preview
// (3) dry-run semantics SQL của bản vá chargeLlm trên RAGS-00 (45/40 — không đổi số)
import ZAI from "z-ai-web-dev-sdk";
import { PrismaClient } from "@prisma/client";

const zai = await ZAI.create();
console.log("== Gateway có phục vụ đúng model được chỉ định? ==");
for (const m of [null, "glm-4.5-flash", "glm-4.5", "glm-4.6", "glm-4.5-air"]) {
  try {
    const body = {
      messages: [{ role: "user", content: "Trả lời đúng một chữ: OK" }],
      thinking: { type: "disabled" },
    };
    if (m) body.model = m;
    const c = await zai.chat.completions.create(body);
    console.log(`  chỉ định=${m ?? "(mặc định)"} → phục vụ bởi: ${c.model ?? "?"}`);
  } catch (e) {
    console.log(`  chỉ định=${m} → LỖI: ${String(e.message).slice(0, 90)}`);
  }
}

const p = new PrismaClient();
console.log("\n== Quét ký tự CJK (Hán) rò rỉ trong bản VI ==");
const arts = await p.$queryRawUnsafe(
  `SELECT slug, lang, status, "contentMd", "titleVi", "contentVi" FROM "Article" WHERE lang='vi' OR "contentVi" IS NOT NULL`
);
let clean = 0;
for (const a of arts) {
  const texts = [a.contentMd, a.titleVi, a.contentVi].filter(Boolean);
  if (!texts.length) continue;
  const cjk = texts.join(" ").match(/[\u3400-\u9fff\uf900-\ufaff]/g) || [];
  if (cjk.length) {
    const uniq = [...new Set(cjk)];
    console.log(`  CJK×${cjk.length} [${a.status}·${a.lang}] ${a.slug} — ký tự: ${uniq.slice(0, 10).join(" ")}`);
  } else clean++;
}
console.log(`  → ${clean}/${arts.length} bản VI sạch CJK`);

// Dry-run SQL bản vá chargeLlm: RAGS-00 đã 45/40 → kỳ vọng 0 rows, llmUsed không đổi
const PID = "156d5b59-2c57-4961-8bac-41c56b832eac"; // RAGS-00
const before = await p.$queryRawUnsafe(`SELECT "llmUsed" FROM "Project" WHERE "id"='${PID}'`);
const n = await p.$executeRawUnsafe(
  `UPDATE "Project" SET "llmUsed" = "llmUsed" + 1 WHERE "id"='${PID}' AND ("llmBudget" <= 0 OR "llmUsed" < "llmBudget")`
);
const after = await p.$queryRawUnsafe(`SELECT "llmUsed" FROM "Project" WHERE "id"='${PID}'`);
console.log(`\n== Dry-run SQL bản vá chargeLlm trên RAGS-00 (đã vượt trần) ==`);
console.log(
  `  rows_affected=${n} (kỳ vọng 0) · llmUsed trước=${before[0].llmUsed} · sau=${after[0].llmUsed} (kỳ vọng giữ nguyên)`
);
await p.$disconnect();
