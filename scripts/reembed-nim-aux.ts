// THE SOURCE — RE-EMBED PHỤ TRỢ sang NIM: GraphCommunity (289) + DomainDigest (5).
// FIX 24/11 (TB cấp lại key NIM): sau khi reembed-nim.ts xong phần node paper, kho node
// là NIM nhưng vector CỘNG ĐỒNG + DIGEST vẫn là thế hệ local-hash (chấm 17/11 — cosine
// 1.0000 so local-hash tái tạo) → query NIM khớp cosine với community local-hash là
// sai thế hệ — router "dự báo" (globalTopCommunities + digest) âm thầm suy sụp.
// Script này đưa TOÀN BỘ hạng mục vector về MỘT thế hệ NIM 2048:
//   · GraphCommunity.embed — text = summary || label (đúng leiden.ts dòng ~147)
//   · DomainDigest.embed   — text = summary         (đúng digest.ts dòng ~74)
// Chạy: (set -a; source .env; set +a; bun scripts/reembed-nim-aux.ts)
// NIM: 1 text/lượt, retry 429/5xx backoff (giống reembed-nim.ts — bài học L17 #4).
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()
const KEY = process.env.NIM_API_KEY
const MODEL = process.env.EMBED_MODEL || "nvidia/nemotron-3.5-embed-1b"

async function nimOne(text: string): Promise<number[]> {
  const clipped = text.slice(0, 1000)
  let lastErr = ""
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch("https://integrate.api.nvidia.com/v1/embeddings", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, input: [clipped], input_type: "passage", truncate: "END" }),
    })
    if (res.ok) {
      const json = (await res.json()) as { data: { embedding: number[] }[] }
      return json.data[0].embedding
    }
    lastErr = `HTTP ${res.status}`
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, attempt * 1500))
      continue
    }
    break
  }
  throw new Error(`NIM ${lastErr}`)
}

async function main() {
  if (!KEY) throw new Error("Thiếu NIM_API_KEY — nạp env trước khi chạy")

  // 1) cộng đồng — text = summary || label (đúng chỗ sinh vector ở leiden.ts)
  const coms = await db.graphCommunity.findMany({ select: { id: true, label: true, summary: true } })
  console.log(`── re-embed ${coms.length} cộng đồng Leiden sang NIM (${MODEL})`)
  let done = 0
  let fail = 0
  for (const c of coms) {
    const text = c.summary || c.label || ""
    if (!text) continue
    try {
      const v = await nimOne(text)
      await db.graphCommunity.update({ where: { id: c.id }, data: { embed: JSON.stringify(v) } })
      done++
    } catch (e) {
      fail++
      console.error(`  ✗ ${(c.label || "?").slice(0, 60)}: ${(e as Error).message}`)
    }
  }
  console.log(`  xong: ${done} ok · ${fail} lỗi`)

  // 2) domain digest — text = summary (đúng digest.ts)
  const dgs = await db.domainDigest.findMany({ select: { domain: true, tier: true, summary: true } })
  console.log(`── re-embed ${dgs.length} domain digest sang NIM`)
  let doneD = 0
  for (const d of dgs) {
    if (!d.summary) continue
    try {
      const v = await nimOne(d.summary)
      await db.domainDigest.update({
        where: { domain_tier: { domain: d.domain, tier: d.tier } },
        data: { embed: JSON.stringify(v) },
      })
      doneD++
    } catch (e) {
      console.error(`  ✗ ${d.domain}/t${d.tier}: ${(e as Error).message}`)
    }
  }
  console.log(`  xong: ${doneD}/${dgs.length}`)

  // 3) kiểm chứng cuối: mọi vector còn lại là local-hash không?
  const leftovers: string[] = []
  for (const c of await db.graphCommunity.findMany({ select: { label: true, summary: true, embed: true } })) {
    const v = JSON.parse(c.embed)
    if (v.length !== 2048) leftovers.push(`community ${(c.label || "?").slice(0, 40)}`)
  }
  console.log(`── kiểm tra chiều: ${leftovers.length ? "LỆCH: " + leftovers.join(" · ") : "toàn bộ 2048 chiều ✓"}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
