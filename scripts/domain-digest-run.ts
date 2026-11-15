// THE SOURCE — chạy tay digest 2 tầng (P2 · RB 6)
// Dùng giữa ngày khi cần refresh digest ( Leiden chạy lại tay / kho thay đổi lớn)
// mà không chạy nguyên pha CONSOLIDATE. Đêm, bước consolidate:domain_digest tự
// chạy digest này — script này KHÔNG ghi JobStep (chỉ upsert DomainDigest +
// AgentRun) nên không phá idempotent của pha đêm.
// Chạy: unset DATABASE_URL && bun scripts/domain-digest-run.ts
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

async function main() {
  const { computeDomainDigests } = await import("../src/lib/digest")
  console.log("── digest 2 tầng (chạy tay) · P2 RB 6")
  const t0 = Date.now()
  const r = await computeDomainDigests()
  console.log(`\n── XONG trong ${((Date.now() - t0) / 1000).toFixed(0)}s · ${r.llmCalls} LLM call (cap 5/đêm)`)
  for (const x of r.results) {
    console.log(`  ${x.ok ? "✓" : "✗"} ${x.domain} (tier ${x.tier}): ${x.communities} cộng đồng · ${x.summaryChars} ký tự${x.error ? ` · ${x.error}` : ""}`)
  }
  // xem nhanh digest domain đầu tiên
  const first = await db.domainDigest.findFirst({ where: { tier: 2 }, orderBy: { domain: "asc" } })
  if (first) console.log(`\n[mẫu · ${first.domain}] ${first.summary.slice(0, 400)}…`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
