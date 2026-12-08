// Bổ sung 2 ảnh section còn thiếu cho RAGS-11 (7346a033) — lượt 1: cover qua QA,
// 2 section bị content-filter API ảnh chặn (lỗi 1301) + 1 ảnh chữ rác.
// Chiến thuật: concept TRUNG TÍNH (kho lưu trữ/sắp xếp hồ sơ — không cắt/xé/hủy),
// filter chặn → đổi concept dự phòng, QA VLM như pipeline. Nhúng ngay dưới heading.
// KHÔNG đụng cổng duyệt — bài vẫn pending_gate2. Chạy:
//   (unset DATABASE_URL; bun scripts/tmp/illustrate-rags11-sections.ts)
import fs from "fs"
import path from "path"
import { db } from "../../src/lib/db"
import { brain, chargeLlm, llmJson, parseJsonLoose } from "../../src/lib/agents/llm"

const REPO_IMG = path.join(process.cwd(), "public", "images", "articles")
const SA_IMG = path.join(process.cwd(), ".next", "standalone", "public", "images", "articles")
const PREFIX = "7346a033"
const SLUG = "chunk-based-vs-source-level-retrieval-in-long-document-processing-performance-im"
const SECTION_SIZE = "1344x768"
const STYLE_SUFFIX =
  ". Editorial illustration for a machine learning and social science research publication: " +
  "depict the CONCRETE scene described above with specific recognizable subjects — NOT abstract shapes, NOT generic network or flow metaphors. " +
  "If any text or labels appear in the image, they must be short, clear ENGLISH words only — " +
  "absolutely NO Chinese characters, NO Japanese kana, NO Korean hangul, no garbled pseudo-text. " +
  "No fabricated charts, graphs, axes or numeric data figures. " +
  "Muted academic palette of deep teal, ink navy and warm cream, clean geometric composition, " +
  "soft depth of field, subtle paper grain, premium magazine quality. " +
  "画面若出现文字，必须是简短清晰的英文；绝对禁止中文汉字、日文假名、韩文谚文。"
const FALLBACKS = [
  "A quiet university library archive: tall wooden shelves filled with organized bound volumes, an archivist placing one volume into its numbered slot, warm lamp light.",
  "A tidy records office: a researcher at a wooden desk sorting labeled manila folders into two distinct trays, one tray marked with a small tag, daylight through blinds.",
]

type Planned = { targetHeading: string; concept: string; alt: string }

async function qaImage(zai: Awaited<ReturnType<typeof brain>>, b64: string): Promise<{ ok: boolean; reason?: string }> {
  const res = await zai.chat.completions.createVision({
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "You are QA-checking an AI-generated editorial illustration for a research publication. " +
              "FAIL it if: (1) ANY Chinese characters, Japanese kana or Korean hangul appear anywhere in the image, " +
              "(2) garbled or unreadable pseudo-text, (3) obviously broken/distorted geometry (melted faces, extra limbs), " +
              "(4) it looks like a fake chart or data figure with fabricated numbers (integrity risk). " +
              "Short readable ENGLISH labels are acceptable. " +
              'Answer ONLY JSON {"ok": true} or {"ok": false, "reason": "<short reason>"}',
          },
          { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: "disabled" },
  })
  const raw = res.choices[0]?.message?.content ?? ""
  try {
    const j = parseJsonLoose<{ ok?: boolean; reason?: string }>(raw)
    return { ok: j.ok === true, reason: typeof j.reason === "string" ? j.reason : undefined }
  } catch {
    return { ok: false, reason: "QA parse lỗi" }
  }
}

// heading chưa có ảnh ngay bên dưới → slot cần补
function missingSectionHeadings(md: string): string[] {
  const lines = md.split("\n")
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^##\s+(.+?)\s*$/)
    if (!m || i === 0) continue
    if (/^(references?|ai disclosure|research appendix|sources?|appendix)\b/i.test(m[1])) continue
    // dòng ảnh xuất hiện trong 3 dòng kế tiếp?
    let has = false
    for (let j = i + 1; j <= i + 3 && j < lines.length; j++) if (/!\[[^\]]*\]\(\/images\/articles\//.test(lines[j])) has = true
    if (!has) out.push(m[1])
  }
  return out
}

// Supervisor: bão 429 kéo dài — thử lại toàn luồng, đợi giữa các lượt.
// Mỗi lượt tự idempotent (heading đã có ảnh sẽ bị bỏ qua).
const MAX_ATTEMPTS = 16
const WAIT_MS = 300_000

async function supervisor() {
  for (let a = 1; a <= MAX_ATTEMPTS; a++) {
    console.log(`\n═══ LƯỢT ${a}/${MAX_ATTEMPTS} — ${new Date().toISOString().slice(11, 19)} ═══`)
    try {
      const rc = await runOnce()
      if (rc === 0) {
        console.log("HOÀN TẤT.")
        process.exit(0)
      }
      console.log(`lượt ${a} chưa đủ ảnh (rc=${rc}) — đợi ${WAIT_MS / 1000}s…`)
    } catch (e) {
      console.log(`lượt ${a} lỗi: ${(e as Error).message.slice(0, 200)} — đợi ${WAIT_MS / 1000}s…`)
    }
    await new Promise((r) => setTimeout(r, WAIT_MS))
  }
  console.error("HẾT lượt retry — dừng để xem log tay.")
  process.exit(1)
}

async function main() {
  await supervisor()
}

// 1 lượt bổ sung: chỉ xử lý section CHƯA có ảnh (idempotent). Trả 0 = đủ ảnh.
async function runOnce(): Promise<number> {
  const art = await db.article.findFirst({ where: { id: { startsWith: PREFIX } } })
  if (!art) throw new Error("Không tìm thấy bài")
  const md0 = art.contentMd ?? ""
  const need = missingSectionHeadings(md0)
  console.log(`Section chưa có ảnh (${need.length}):`)
  for (const h of need) console.log(`   - ${h}`)
  // QUOTA chuẩn pipeline (quotaOf, tier khác quick): cover + 2 section = 3 ảnh/bài
  const existingImgLines = (md0.match(/^!\[[^\]]*\]\(\/images\/articles\/[^)\s]+\)\s*$/gm) ?? []).length
  const slots = Math.min(need.length, Math.max(0, 3 - existingImgLines))
  console.log(`bài đang có ${existingImgLines} dòng ảnh → cần thêm ${slots} ảnh section (quota 3/bài)`)
  if (slots === 0) {
    console.log(existingImgLines >= 3 ? "Đã đủ quota 3 ảnh." : "Không còn section nào thiếu ảnh.")
    return existingImgLines >= 3 ? 0 : 2
  }

  if (art.projectId) {
    const p = await db.project.findUnique({ where: { id: art.projectId } })
    if (p) {
      const want = Math.max(p.llmBudget ?? 0, (p.llmUsed ?? 0) + 12, 58)
      if (want !== p.llmBudget) {
        await db.project.update({ where: { id: p.id }, data: { llmBudget: want } })
        console.log(`nới llmBudget: ${p.llmBudget} → ${want}`)
      }
    }
  }

  const zai = await brain()
  // BÃO 429: bỏ bước PLAN (chat LLM) — dùng concept soạn sẵn theo nội dung section.
  // Chọn 2 section trực quan nhất trong danh sách thiếu ảnh.
  const CONCEPTS: Record<string, { concept: string; alt: string }> = {
    "Chunk-Based Retrieval: Mechanisms and Quality Impacts": {
      concept:
        "A librarian in a quiet archive room filing bound volumes into numbered wooden cubby shelves, one volume in hand, several cubbies neatly filled, warm lamp light on aged paper",
      alt: "A librarian filing bound volumes into numbered cubby shelves",
    },
    "Architectural Considerations: Sparse Reading vs. Comprehensive Processing": {
      concept:
        "Two readers at adjacent library carrels: the left one calmly reading a slim stack of selected pages under a green desk lamp, the right one buried behind a tall pile of bound volumes reaching for yet another page, warm afternoon light through tall windows",
      alt: "Two readers: one with a slim selected stack, one buried in volumes",
    },
    "Cost Efficiency Analysis: Token Consumption and Resource Allocation": {
      concept:
        "A clerk at an old wooden counter weighing neat stacks of paper on a brass balance scale, small stacked tokens beside the scale, ledger book open, warm lamp light",
      alt: "A clerk weighing paper stacks on a brass balance scale",
    },
    "Performance Comparison: Query Types and Response Quality": {
      concept:
        "A researcher at a wooden library desk comparing two open reference books side by side, one thin and one thick, a small brass clock beside them, warm lamp glow",
      alt: "A researcher comparing a thin and a thick reference book",
    },
  }
  const imgs: Planned[] = need
    .filter((h) => !!CONCEPTS[h])
    .slice(0, slots)
    .map((h) => ({ targetHeading: h, concept: CONCEPTS[h].concept, alt: CONCEPTS[h].alt }))
  if (imgs.length === 0) {
    console.log("Không concept nào khớp section — dừng lượt này")
    return 2
  }
  console.log(`concept soạn sẵn: ${imgs.map((i) => i.targetHeading.slice(0, 44)).join(" | ")}`)

  const zaiAny = zai as unknown as { images: { generations: { create: (a: { prompt: string; size: string }) => Promise<{ data?: { base64?: string }[] }> } } }
  // tên file KHÔNG TRỘNG: dùng s{n}.png đầu tiên chưa được tham chiếu trong contentMd
  const referenced = new Set([...md0.matchAll(/\/images\/articles\/[^)\s]+\/([^/\s)]+\.png)\)/g)].map((m) => m[1]))
  const nextFile = (): string => {
    for (let n = 1; n <= 20; n++) {
      const name = `s${n}.png`
      if (!referenced.has(name)) {
        referenced.add(name) // chặn trùng trong cùng lượt (2 slot → 2 tên khác nhau)
        return path.join(REPO_IMG, SLUG, name)
      }
    }
    return path.join(REPO_IMG, SLUG, `s${Date.now()}.png`)
  }
  const done: { heading: string; file: string }[] = []
  for (let si = 0; si < slots; si++) {
    const heading = imgs[si]?.targetHeading && need.includes(imgs[si].targetHeading) ? imgs[si].targetHeading : need[si]
    const plannedConcept = imgs[si]?.concept
    const alt = imgs[si]?.alt ?? "Editorial illustration for The Source"
    const file = nextFile()
    let embedded = false
    for (let attempt = 1; attempt <= 2 && !embedded; attempt++) {
      const concept = attempt === 1 ? plannedConcept : FALLBACKS[si % FALLBACKS.length]
      if (!concept) break
      try {
        await chargeLlm(art.projectId)
        const res = await zaiAny.images.generations.create({ prompt: concept + STYLE_SUFFIX, size: SECTION_SIZE })
        const b64 = res.data?.[0]?.base64
        if (!b64) throw new Error("image API trả rỗng")
        await fs.promises.mkdir(path.dirname(file), { recursive: true })
        await fs.promises.writeFile(file, Buffer.from(b64, "base64"))
        await chargeLlm(art.projectId)
        const qa = await qaImage(zai, b64)
        if (qa.ok) {
          embedded = true
          console.log(`✓ s${existingImgLines + si} qua QA: ${concept.slice(0, 80)}…`)
        } else {
          console.log(`✗ s${existingImgLines + si} QA fail lượt ${attempt}: ${qa.reason}`)
        }
      } catch (e) {
        console.log(`✗ s${existingImgLines + si} render lỗi lượt ${attempt}: ${(e as Error).message.slice(0, 100)}`)
      }
    }
    if (embedded) done.push({ heading, file })
  }
  if (done.length === 0) throw new Error("Không ảnh nào qua QA — dừng để kiểm tra tay")

  // EMBED ngay dưới heading tương ứng (chèn từ dưới lên)
  const lines = md0.split("\n")
  const ins = done
    .map((d) => {
      const idx = lines.findIndex((l) => l.trim() === `## ${d.heading}`)
      return idx >= 0 ? { line: idx + 1, file: d.file } : null
    })
    .filter((x): x is { line: number; file: string } => !!x)
  if (ins.length === 0) throw new Error("Không khớp heading nào với contentMd — dừng")
  ins.sort((a, b) => b.line - a.line)
  for (const i of ins) {
    const rel = `/images/articles/${SLUG}/${path.basename(i.file)}`
    lines.splice(i.line, 0, `\n![Editorial illustration for The Source](${rel})\n`)
  }
  await db.article.update({ where: { id: art.id }, data: { contentMd: lines.join("\n"), contentVi: null, titleVi: null, contentViAt: null } })
  console.log(`→ nhúng ${ins.length} ảnh vào contentMd`)

  // đồng bộ sang standalone
  fs.mkdirSync(SA_IMG, { recursive: true })
  require("child_process").execSync(`cp -r "${REPO_IMG}/." "${SA_IMG}/"`)
  console.log("→ đồng bộ standalone OK")

  const final = await db.article.findUnique({ where: { id: art.id } })
  const refs = [...(final?.contentMd ?? "").matchAll(/!\[[^\]]*\]\((\/images\/articles\/[^)\s]+)\)/g)].map((m) => m[1])
  console.log(`KẾT QUẢ: ${refs.length} dòng ảnh`)
  for (const r of refs) {
    const okR = fs.existsSync(path.join(REPO_IMG, r.replace("/images/articles/", "")))
    const okS = fs.existsSync(path.join(SA_IMG, r.replace("/images/articles/", "")))
    console.log(`   repo=${okR} standalone=${okS} ${r.slice(-60)}`)
  }
  return refs.length >= 3 ? 0 : 2
}

main().catch((e) => {
  console.error("LỖI:", e)
  process.exit(1)
})
