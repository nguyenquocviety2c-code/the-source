// ts-diag-llmbudget.mjs — chẩn đoán lỗi "Vượt trần LLM của charter: 45/40 lệnh gọi"
// Trả lời: (1) charter nào vượt trần, (2) budget tiêu vào đâu, (3) các lần thử thất bại
// khi nào (JobStep lỗi nhắc 'Vượt trần'), (4) bài đang kẹt ở gate2.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
const q = (s) => p.$queryRawUnsafe(s);
const ts = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace("T", " ") : "-");
try {
  console.log("== TOÀN BỘ CHARTER: llmUsed/llmBudget ==");
  const projects = await q(
    `SELECT id, code, status, "llmUsed", "llmBudget", "createdAt" FROM "Project" ORDER BY "llmUsed" DESC`
  );
  for (const pr of projects) {
    const flag = pr.llmUsed > pr.llmBudget ? "  ← VƯỢT TRẦN" : "";
    console.log(
      `${String(pr.llmUsed).padStart(3)}/${String(pr.llmBudget).padStart(3)} lệnh · [${pr.status}] ${pr.code} · tạo ${ts(pr.createdAt)} · id=${pr.id}${flag}`
    );
  }

  for (const o of projects.filter((x) => x.llmUsed > x.llmBudget || x.llmUsed >= x.llmBudget - 2)) {
    console.log(`\n== CHI TIẾT ${o.code} (used=${o.llmUsed}/${o.llmBudget}) ==`);
    const runs = await q(
      `SELECT "agentRole", count(*)::int AS n, max("createdAt") AS last FROM "AgentRun" WHERE "projectId"='${o.id}' GROUP BY "agentRole" ORDER BY n DESC`
    );
    console.log("  AgentRun theo vai trò:");
    for (const r of runs) console.log(`    ${r.agentRole}: ${r.n} runs · cuối ${ts(r.last)} UTC`);
    const arts = await q(
      `SELECT slug, title, lang, status, ("contentVi" IS NOT NULL) AS vi, length("contentMd") AS len, "updatedAt" FROM "Article" WHERE "projectId"='${o.id}' ORDER BY "updatedAt" DESC LIMIT 12`
    );
    console.log("  Bài viết:");
    for (const a of arts)
      console.log(
        `    [${a.status}] ${a.lang}${a.vi ? "+vi" : ""} len=${a.len} · ${String(a.title).slice(0, 55)} · ${ts(a.updatedAt)}`
      );
    const jobs = await q(
      `SELECT "jobType", status, count(*)::int AS n, max("createdAt") AS last FROM "Job" WHERE "projectId"='${o.id}' GROUP BY "jobType", status ORDER BY last DESC`
    );
    console.log("  Job theo loại:");
    for (const j of jobs) console.log(`    ${j.jobType}/${j.status}: ${j.n} · cuối ${ts(j.last)}`);
  }

  console.log("\n== JobStep lỗi nhắc 'Vượt trần' (toàn hệ thống, 12 gần nhất) ==");
  const errs = await q(
    `SELECT j."jobType", s.name, s.error, s."finishedAt", s."startedAt" FROM "JobStep" s JOIN "Job" j ON j.id=s."jobId" WHERE s.error LIKE '%Vượt trần%' ORDER BY s."finishedAt" DESC NULLS LAST LIMIT 12`
  );
  if (errs.length === 0) console.log("  (không có — lỗi chỉ xảy ra ở route dịch preview ngoài job)");
  for (const e of errs)
    console.log(`  ${ts(e.finishedAt)} · ${e.name} · ${(e.error || "").slice(0, 90)}`);

  console.log("\n== Bài pending_gate2 (mọi charter) ==");
  const gate2 = await q(
    `SELECT a.slug, a.lang, a.title, p.code, a."projectId", ("contentVi" IS NOT NULL) AS vi FROM "Article" a LEFT JOIN "Project" p ON p.id=a."projectId" WHERE a.status='pending_gate2' ORDER BY a."updatedAt" DESC`
  );
  for (const g of gate2)
    console.log(`  ${g.code} · ${g.lang}${g.vi ? "+vi" : ""} · ${String(g.title).slice(0, 60)}`);

  console.log("\n== JobStep thất bại 5 gần nhất (mọi loại) ==");
  const fails = await q(
    `SELECT j."jobType", s.name, s.error, s."finishedAt" FROM "JobStep" s JOIN "Job" j ON j.id=s."jobId" WHERE s.status='failed' ORDER BY s."finishedAt" DESC NULLS LAST LIMIT 5`
  );
  for (const f of fails)
    console.log(`  ${ts(f.finishedAt)} · ${f.name} · ${(f.error || "").slice(0, 100)}`);
} catch (e) {
  console.error("ERR", String(e.message).slice(0, 400));
} finally {
  await p.$disconnect();
}
