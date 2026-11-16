// GOLDEN SET BUILD (RB 8.1) — soạn 80 câu hỏi đánh giá (20/domain × 4 domain).
//
// Nguồn moi câu hỏi TỪ DỮ LIỆU THẬT (chống thiên lệch soạn tay — RB 8.1):
//   (a) researchQuestions của các project đã chạy (nguyên văn TB duyệt charter);
//   (b) suy dẫn từ nguồn thật trong kho: LLM đọc title + abstract → đặt câu hỏi
//       nghiên cứu EN gắn đúng 1–3 bài (origin = fromTitle để đối chiếu);
//   (c) chỉ khi thiếu mới viết tay — ghi rõ nguồn gốc từng câu vào metadata.
//
// Câu chữ CỐ ĐỊNH sau khi tạo (id gs-<domain>-nn) — mọi lượt đánh giá sau dùng
// đúng file này. Chạy: unset DATABASE_URL && bun scripts/golden-set-build.ts
// (idempotent: file đã tồn tại thì TỪ CHỐI ghi đè — muốn tạo lại thì xoá file.)
import { PrismaClient } from "@prisma/client"
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { llmJson } from "../src/lib/agents/llm"

const db = new PrismaClient()
const OUT_DIR = join(process.cwd(), "docs", "golden")
const OUT_FILE = join(OUT_DIR, "golden-set.json")
const DOMAINS = ["formal", "life", "social", "applied"] as const
const PER_DOMAIN = 20

// RNG có seed — lượt chạy lại cho cùng kết quả抽样 (snapshot cố định RB 8.3)
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261115)

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

async function main() {
  if (existsSync(OUT_FILE)) {
    console.error(`✗ ${OUT_FILE} đã tồn tại — câu chữ golden set phải CỐ ĐỊNH (RB 8.1).`)
    console.error(`  Muốn tạo lại: xoá file rồi chạy lại. Thoát, không ghi đè.`)
    process.exit(1)
  }

  const sourceCount = await db.source.count()
  const nodeCount = await db.graphNode.count()
  console.log(`── golden set build · snapshot kho: ${sourceCount} nguồn / ${nodeCount} node`)

  // (a) câu hỏi thật từ charter các project
  const projects = await db.project.findMany({ select: { code: true, domain: true, researchQuestions: true } })
  const fromProjects = new Map<string, { q: string; type: string; origin: string }[]>()
  for (const p of projects) {
    const rqs = (p.researchQuestions as { q: string; type?: string }[]) ?? []
    for (const r of rqs) {
      if (!r?.q || r.q.length < 10) continue
      const list = fromProjects.get(p.domain) ?? []
      if (!list.some((x) => x.q === r.q)) {
        list.push({ q: r.q, type: r.type || "mô tả", origin: `project:${p.code}` })
        fromProjects.set(p.domain, list)
      }
    }
  }

  const questions: { id: string; domain: string; q: string; type: string; origin: string }[] = []
  let llmCalls = 0

  for (const domain of DOMAINS) {
    // (b) nguồn thật của domain: node paper có sourceId → join Source
    const nodes = await db.graphNode.findMany({
      where: { domain, kind: "paper" },
      select: { props: true },
      take: 30000,
    })
    const srcIds = [...new Set(nodes.map((n) => (n.props as Record<string, unknown> | null)?.sourceId).filter((v): v is string => typeof v === "string"))]
    const sources = await db.source.findMany({
      where: { id: { in: srcIds }, trustScore: { gte: 0.6 }, abstract: { not: null } },
      select: { title: true, abstract: true, trustScore: true },
      take: 5000,
    })
    // ưu tiên trust cao, trộn ngẫu nhiên có seed trong nhóm trust ngang nhau
    const pool = shuffled(sources).sort((a, b) => (b.trustScore ?? 0) - (a.trustScore ?? 0)).slice(0, 400)

    const projQs = (fromProjects.get(domain) ?? []).slice(0, PER_DOMAIN)
    console.log(`\n[${domain}] ${projQs.length} câu từ project charter · ${pool.length} nguồn thật trong pool`)

    let derived: { q: string; type: string; fromTitle: string }[] = []
    const need = PER_DOMAIN - projQs.length
    if (need > 0 && pool.length > 0) {
      const sample = shuffled(pool).slice(0, Math.min(34, pool.length))
      const lines = sample
        .map((s, i) => `${i + 1}. ${s.title} || ${(s.abstract ?? "").slice(0, 320).replace(/\s+/g, " ")}`)
        .join("\n")
      try {
        const out = await llmJson<{ questions?: { q: string; type?: string; fromTitle?: string; fromIdx?: number }[] }>({
          projectId: null, // hệ thống — không tính budget project (đếm riêng ở báo cáo)
          jsonMode: true,
          messages: [
            {
              role: "assistant",
              content:
                "Bạn đang xây bộ câu hỏi đánh giá (golden set) cho hệ thống truy xuất tài liệu nghiên cứu tiếng Anh. " +
                `Từ danh sách ${sample.length} bài báo (title || abstract rút gọn), đặt ${need + 6} CÂU HỎI NGHIÊN CỨU BẰNG TIẾNG ANH, mỗi câu ` +
                "được trả lời tốt bởi đúng 1–3 bài trong danh sách — hỏi về PHÁT HIỆN / PHƯƠNG PHÁP cụ thể của bài đó, " +
                "không hỏi chung chung. Phân bố loại: ~55% \"mô tả\" (hiện trạng/what/how), ~30% \"nhân quả\" (tác động/hiệu quả), " +
                "~15% \"dự báo\" (xu hướng tương lai). " +
                'Trả JSON: {"questions": [{"q": "...", "type": "mô tả|nhân quả|dự báo", "fromIdx": <số thứ tự bài gốc 1..N>}]}',
            },
            { role: "user", content: `Danh sách bài báo:\n${lines}` },
          ],
        })
        llmCalls++
        derived = (out.questions ?? [])
          .filter((r) => r.q && r.q.length > 15)
          .map((r) => ({
            q: r.q,
            type: ["mô tả", "nhân quả", "dự báo"].includes(r.type ?? "") ? r.type! : "mô tả",
            fromTitle: r.fromIdx && sample[r.fromIdx - 1] ? sample[r.fromIdx - 1].title : (r.fromTitle ?? "?"),
          }))
        console.log(`  LLM suy dẫn được ${derived.length} câu (từ ${sample.length} nguồn mẫu)`)
      } catch (e) {
        console.warn(`  ⚠ LLM lỗi (${(e as Error).message.slice(0, 80)}) — dùng fallback template`)
      }
    }

    // fallback (c): template từ title khi LLM không đủ câu
    const domainQs: { q: string; type: string; origin: string }[] = [...projQs]
    for (const d of derived) {
      if (domainQs.length >= PER_DOMAIN) break
      if (domainQs.some((x) => x.q === d.q)) continue
      domainQs.push({ q: d.q, type: d.type, origin: `derived:${d.fromTitle.slice(0, 90)}` })
    }
    if (domainQs.length < PER_DOMAIN) {
      const used = new Set(derived.map((d) => d.fromTitle))
      for (const s of shuffled(pool)) {
        if (domainQs.length >= PER_DOMAIN) break
        if (used.has(s.title)) continue
        domainQs.push({
          q: `What does recent research find about: ${s.title.replace(/\.$/, "")}?`,
          type: "mô tả",
          origin: `template:${s.title.slice(0, 90)}`,
        })
      }
    }

    domainQs.slice(0, PER_DOMAIN).forEach((q, i) => {
      questions.push({ id: `gs-${domain}-${String(i + 1).padStart(2, "0")}`, domain, ...q })
    })
    console.log(`  → ${Math.min(domainQs.length, PER_DOMAIN)} câu cho ${domain}`)
  }

  mkdirSync(OUT_DIR, { recursive: true })
  const payload = {
    version: 1,
    createdAt: new Date().toISOString(),
    snapshot: { sourceCount, nodeCount, note: "đánh giá về sau luôn đo trên câu chữ cố định này (RB 8.3)" },
    llmCallsUsed: llmCalls,
    questions,
  }
  writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2))

  // thống kê
  const byType: Record<string, number> = {}
  const byDomain: Record<string, number> = {}
  const byOriginKind: Record<string, number> = {}
  for (const q of questions) {
    byType[q.type] = (byType[q.type] ?? 0) + 1
    byDomain[q.domain] = (byDomain[q.domain] ?? 0) + 1
    const kind = q.origin.split(":")[0]
    byOriginKind[kind] = (byOriginKind[kind] ?? 0) + 1
  }
  console.log(`\n── XONG: ${questions.length} câu → ${OUT_FILE}`)
  console.log(`   theo domain: ${JSON.stringify(byDomain)}`)
  console.log(`   theo loại:   ${JSON.stringify(byType)}`)
  console.log(`   nguồn gốc:   ${JSON.stringify(byOriginKind)} · LLM calls: ${llmCalls}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
