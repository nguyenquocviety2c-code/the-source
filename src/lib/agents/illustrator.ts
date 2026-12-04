// ILLUSTRATOR (UI-ILLU · BB 28 — thiết kế agent hình ảnh cho bài viết)
// QUYẾT ĐỊNH THIẾT KẾ: 1 AGENT (không phải team) — xem docs/image-agent.md
// Luồng 4 bước bên trong 1 agent (mỗi bước 1 năng lực mô hình khác nhau):
//   1. PLAN   (LLM)     — chọn concept minh hoạ cho từng slot + alt text EN
//   2. RENDER (image AI) — sinh ảnh theo concept + style cố định do CODE ép
//   3. QA     (VLM)     — kiểm text rác / biến dạng / chất lượng → fail regenerate 1 lần → vẫn fail BỎ Ảnh
//   4. EMBED            — chèn ảnh vào contentMd: cover sau tiêu đề, section ngay dưới heading
// Nguyên tắc:
//   · BEST-EFFORT: ảnh KHÔNG BAO GIỜ chặn pipeline — lỗi bất kỳ → bài vẫn lên Cổng 2
//   · Tính trần LLM charter như mọi call mô hình khác (plan + QA; render charge 1/ảnh)
//   · Idempotent: bài đã chứa /images/articles/<slug>/ → bỏ qua (an toàn khi step retry)
//   · TOÀN VẸN NGHIÊP VỤ: KHÔNG sinh biểu đồ/số liệu giả — chỉ minh hoạ editorial CỤ THỂ gắn nội dung
//   · 17/11/2026 (chỉ thị TB): KHÔNG chèn caption "Illustration: AI-generated…" dưới ảnh nữa
//   · 25/11/2026 (chỉ thị TB — 2 lỗi): (a) ảnh còn trừu tượng, ít minh hoạ nội dung → concept CỤ THỂ
//     neo vào trích đoạn mở đầu mỗi section (đưa thẳng vào prompt PLAN); (b) một số ảnh có CHỮ TRUNG
//     (model ảnh mặc định gen CJK khi vẽ chữ) → cấm song ngữ EN+Hán ở prompt RENDER + QA VLM
import fs from "fs/promises"
import path from "path"
import { db } from "../db"
import { repoRoot } from "../paths"
import { brain, chargeLlm, llmJson, logAgentRun, parseJsonLoose } from "./llm"

export type IllustrateResult = {
  planned: number
  embedded: number
  dropped: number
  skipped?: string
  notes: string[]
}

// FIX 04/12 (path standalone — phát hiện trên bài 144): PM2 chạy standalone,
// server.js chdir vào .next/standalone → cover ghi theo cwd cũ rơi vào
// .next/standalone/public (bị XOÁ khi build lại + không vào git + KHÔNG được
// serve vì static manifest chỉ gom lúc build). Ghi về repo gốc — được commit,
// sống qua build, và serve ngay sau lần build kế tiếp (cp -r public
// .next/standalone/ trong npm run build). Publisher đọc ảnh đồng bộ repoRoot()
// (publish/adapters.ts).
const IMG_DIR = path.join(repoRoot(), "public", "images", "articles")
const STYLE_SUFFIX =
  ". Editorial illustration for a machine learning and social science research publication: " +
  "depict the CONCRETE scene described above with specific recognizable subjects — NOT abstract shapes, NOT generic network or flow metaphors. " +
  "If any text or labels appear in the image, they must be short, clear ENGLISH words only — " +
  "absolutely NO Chinese characters, NO Japanese kana, NO Korean hangul, no garbled pseudo-text. " +
  "No fabricated charts, graphs, axes or numeric data figures. " +
  "Muted academic palette of deep teal, ink navy and warm cream, clean geometric composition, " +
  "soft depth of field, subtle paper grain, premium magazine quality. " +
  "画面若出现文字，必须是简短清晰的英文；绝对禁止中文汉字、日文假名、韩文谚文。"
const COVER_SIZE = "1472x736" // 2:1 — hero/cover; API đòi mỗi chiều bội số 32, ≤ 2^22px
const SECTION_SIZE = "1344x768" // 7:4 — minh hoạ section (bội số 32 hợp lệ)

export const IMAGE_LINE_RE = /^!\[[^\]]*\]\(\/images\/articles\/[^)\s]+\)\s*$/m

// Số ảnh theo tier: quick 1 cover · deep cover + 2 section (BB 28)
function quotaOf(tier: string): { cover: number; sections: number } {
  return tier === "quick" ? { cover: 1, sections: 0 } : { cover: 1, sections: 2 }
}

function headingsOf(contentMd: string): { text: string; line: number }[] {
  const skip = /^(references?|ai disclosure|research appendix|sources?|appendix)\b/i
  return contentMd
    .split("\n")
    .map((l, i) => ({ m: l.match(/^##\s+(.+?)\s*$/), i }))
    .filter(({ m, i }) => !!m && i > 0 && !skip.test(m![1]))
    .map(({ m, i }) => ({ text: m![1], line: i }))
}

// Trích đoạn ~420 ký tự đầu mỗi section (bỏ dòng ảnh) — neo concept vào NỘI DUNG THẬT (25/11)
function sectionExcerpts(contentMd: string): { heading: string; excerpt: string }[] {
  const lines = contentMd.split("\n")
  return headingsOf(contentMd).map(({ text, line }) => {
    let body = ""
    for (let i = line + 1; i < lines.length; i++) {
      if (/^##\s+/.test(lines[i])) break
      body += lines[i] + "\n"
    }
    const excerpt = body
      .split("\n")
      .filter((l) => l.trim() && !IMAGE_LINE_RE.test(l.trim()))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 420)
    return { heading: text, excerpt }
  })
}

// ── Bước 1: PLAN — LLM chọn concept + alt (style do code ép, LLM không tự ý vẽ kiểu khác) ──
type PlannedImage = { slot: "cover" | "section"; targetHeading?: string; conceptPrompt: string; alt: string }

async function planImages(input: {
  projectId: string | null
  title: string
  summary: string
  sections: { heading: string; excerpt: string }[]
  sectionCount: number
}): Promise<PlannedImage[]> {
  const quota = `Cần ${input.sectionCount + 1} ảnh: 1 cover (slot "cover")${input.sectionCount > 0 ? ` + ${input.sectionCount} minh hoạ section (slot "section", kèm "targetHeading" CHÍNH XÁC trùng 1 heading trong danh sách)` : ""}.`
  const out = await llmJson<{ images: PlannedImage[] }>({
    projectId: input.projectId,
    jsonMode: true,
    messages: [
      {
        role: "assistant",
        content:
          "Bạn là ILLUSTRATOR của The Source (nghiên cứu ML × Xã hội). Chọn concept minh hoạ CỤ THỂ, gắn TRỰC TIẾP với nội dung bài viết — người đọc nhìn ảnh là nhận ra đúng chủ đề. " +
          "conceptPrompt (TIẾNG ANH, 1–2 câu) phải mô tả bối cảnh/đối tượng THẬT mà chính section đó viết tới: con người, động vật, thí nghiệm, công cụ, tình huống xã hội, cơ chế cụ thể " +
          "(VD: 'a dog hearing a ringing bell beside an empty food bowl', 'a hiring manager comparing CVs ranked by an algorithm', 'researchers following arrows through a maze of survey data'). " +
          "CẤM: concept mờ nhạt chung chung ('network of nodes', 'abstract flowing lines', 'data streams', 'glowing connections'), biểu đồ/số liệu giả, người thật có tên, logo thương hiệu. " +
          "Ảnh cover phản ánh chủ đề tổng theo tiêu đề; ảnh section phản ánh đúng section tương ứng (dựa vào đoạn mở đầu). Mỗi ảnh một chủ đề khác biệt rõ ràng. " +
          "Nếu ảnh có chữ thì chỉ là chữ ANH NGẮN — không tiếng Trung/Nhật/Hàn. " +
          `Trả JSON {"images":[{"slot":"cover","conceptPrompt":"<mô tả concept 1–2 câu TIẾNG ANH>","alt":"<alt text tiếng Anh 10–20 từ>"}` +
          (input.sectionCount > 0 ? `,{"slot":"section","targetHeading":"<heading gốc>","conceptPrompt":"…","alt":"…"}` : "") +
          "]}.",
      },
      {
        role: "user",
        content: `Tiêu đề: ${input.title}\nTóm tắt: ${input.summary}\nCác section (heading + đoạn mở đầu):\n${input.sections.map((s) => `- ## ${s.heading}${s.excerpt ? `\n  ${s.excerpt}` : ""}`).join("\n")}\n\n${quota}`,
      },
    ],
  })
  const imgs = (out.images ?? []).filter(
    (im) =>
      im &&
      (im.slot === "cover" || im.slot === "section") &&
      typeof im.conceptPrompt === "string" &&
      im.conceptPrompt.trim().length > 10,
  )
  return imgs.slice(0, input.sectionCount + 1).map((im) => ({
    slot: im.slot,
    targetHeading: typeof im.targetHeading === "string" ? im.targetHeading.trim() : undefined,
    conceptPrompt: im.conceptPrompt.replace(/\s+/g, " ").trim().slice(0, 500),
    alt: (typeof im.alt === "string" ? im.alt : "Editorial illustration for The Source").replace(/\s+/g, " ").trim().slice(0, 200),
  }))
}

// ── Bước 3: QA — VLM kiểm ảnh: chữ CJK (TQ/Nhật/Hàn) / text rác / biến dạng / biểu đồ giả (25/11) ──
async function qaImage(zai: Awaited<ReturnType<typeof brain>>, fileBase64: string): Promise<{ ok: boolean; reason?: string }> {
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
          { type: "image_url", image_url: { url: `data:image/png;base64,${fileBase64}` } },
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
    return { ok: false, reason: "QA parse lỗi" } // parse fail → coi như fail → regenerate 1 lần
  }
}

async function renderAndQa(
  zai: Awaited<ReturnType<typeof brain>>,
  projectId: string | null,
  concept: string,
  alt: string,
  outPath: string,
  size: string,
  notes: string[],
): Promise<string | null> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await chargeLlm(projectId) // render cũng là lệnh gọi mô hình — tính trần cho công bằng
      const prompt =
        concept + STYLE_SUFFIX + (attempt > 1 ? " Render a clean concrete scene matching the description. If any text appears it must be short readable English only — absolutely no Chinese characters. Simple uncluttered composition." : "")
      const res = await zai.images.generations.create({ prompt, size })
      const b64 = res.data?.[0]?.base64
      if (!b64) throw new Error("image API trả rỗng")
      await fs.mkdir(path.dirname(outPath), { recursive: true })
      await fs.writeFile(outPath, Buffer.from(b64, "base64"))
      await chargeLlm(projectId)
      const qa = await qaImage(zai, b64)
      if (qa.ok) return outPath
      notes.push(`QA fail (lượt ${attempt}): ${qa.reason ?? "không rõ"} — ${alt.slice(0, 40)}`)
      if (attempt === 2) {
        await fs.rm(outPath, { force: true })
        return null
      }
    } catch (e) {
      notes.push(`Render/QA lỗi (lượt ${attempt}): ${(e as Error).message.slice(0, 120)}`)
      if (attempt === 2) return null
    }
  }
  return null
}

// ── Bước 4: EMBED — cover sau tiêu đề, section ngay dưới heading khớp ──
function embedImages(contentMd: string, slug: string, planned: PlannedImage[], files: Map<PlannedImage, string>): string {
  const lines = contentMd.split("\n")
  // chèn từ dưới lên để index không lệch
  const insertions: { line: number; block: string }[] = []
  planned.forEach((im) => {
    const file = files.get(im)
    if (!file) return
    const url = `/images/articles/${slug}/${path.basename(file)}`
    // 17/11/2026: chỉ dòng ảnh — TB yêu cầu bỏ caption "Illustration: AI-generated…"
    const block = `![${im.alt}](${url})\n`
    if (im.slot === "cover") {
      // sau dòng tiêu đề (# …) — tìm từ trên xuống
      const t = lines.findIndex((l) => /^#\s+/.test(l))
      insertions.push({ line: t >= 0 ? t + 1 : 0, block })
      return
    }
    // section: khớp heading chính xác → mờ → gồm
    const target = im.targetHeading ?? ""
    const hs = headingsOf(contentMd)
    const hit = hs.find((h) => h.text === target) ?? hs.find((h) => h.text.toLowerCase().includes(target.toLowerCase()) && target.length > 3)
    if (hit) {
      insertions.push({ line: hit.line + 1, block })
    } else {
      // không khớp heading → để sau khối mở bài (block thứ 2) thay vì bỏ
      insertions.push({ line: Math.min(6, lines.length), block })
    }
  })
  insertions.sort((a, b) => b.line - a.line)
  for (const ins of insertions) lines.splice(ins.line, 0, "\n" + ins.block.trim() + "\n")
  return lines.join("\n")
}

// ── Entry: minh hoạ 1 bài (best-effort, idempotent) ──
export async function illustrateArticle(articleId: string): Promise<IllustrateResult> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article || !article.contentMd) return { planned: 0, embedded: 0, dropped: 0, skipped: "không tìm thấy bài", notes: [] }
  const notes: string[] = []
  if (IMAGE_LINE_RE.test(article.contentMd)) {
    return { planned: 0, embedded: 0, dropped: 0, skipped: "bài đã có ảnh (idempotent)", notes }
  }
  const quota = quotaOf(article.tier || "quick")
  if (quota.sections === 0 && quota.cover === 0) {
    return { planned: 0, embedded: 0, dropped: 0, skipped: "tier không cần ảnh", notes }
  }
  const zai = await brain()
  const sections = sectionExcerpts(article.contentMd)
  // 1) PLAN
  let planned: PlannedImage[] = []
  try {
    planned = await planImages({
      projectId: article.projectId,
      title: article.title,
      summary: article.summary ?? "",
      sections,
      sectionCount: sections.length > 0 ? quota.sections : 0,
    })
  } catch (e) {
    notes.push(`Plan lỗi: ${(e as Error).message.slice(0, 120)}`)
    return { planned: 0, embedded: 0, dropped: 0, notes }
  }
  if (planned.length === 0) return { planned: 0, embedded: 0, dropped: 0, notes: ["Plan trả 0 ảnh"] }
  // 2+3) RENDER + QA từng ảnh
  const files = new Map<PlannedImage, string>()
  let dropped = 0
  for (const [i, im] of planned.entries()) {
    const file = await renderAndQa(
      zai,
      article.projectId,
      im.conceptPrompt,
      im.alt,
      path.join(IMG_DIR, article.slug, im.slot === "cover" ? "cover.png" : `s${i}.png`),
      im.slot === "cover" ? COVER_SIZE : SECTION_SIZE,
      notes,
    )
    if (file) files.set(im, file)
    else dropped++
  }
  if (files.size === 0) {
    await logAgentRun({
      agentRole: "illustrator",
      action: "illustrate_article",
      projectId: article.projectId,
      resultSummary: `"${article.title}" — plan ${planned.length} ảnh nhưng 0 ảnh qua QA`,
      lessons: notes,
    })
    return { planned: planned.length, embedded: 0, dropped, notes }
  }
  // 4) EMBED
  const contentMd = embedImages(article.contentMd, article.slug, planned, files)
  // contentMd đổi → bản dịch preview VI cũ hết hiệu lực — xoá cache để
  // translate dịch lại BAO GỒM ảnh (đồng bộ với luồng revision-rewrite)
  await db.article.update({ where: { id: articleId }, data: { contentMd, contentVi: null, titleVi: null, contentViAt: null } })
  await logAgentRun({
    agentRole: "illustrator",
    action: "illustrate_article",
    projectId: article.projectId,
    resultSummary: `"${article.title}" — nhúng ${files.size}/${planned.length} ảnh (cover${files.size > 1 ? ` + ${files.size - 1} section` : ""})${dropped > 0 ? `, bỏ ${dropped} ảnh hỏng QA` : ""}`,
    lessons: notes,
  })
  return { planned: planned.length, embedded: files.size, dropped, notes }
}

// ── Safety-net cho bản dịch VI: LLM dịch có thể làm rơi/m paraphrase dòng ảnh
// markdown → chèn lại chính xác từng ảnh còn thiếu vào vị trí tỷ lệ tương ứng.
// (translateArticle gọi sau khi dịch — dùng cho cả preview lẫn publish.)
export function reembedImagesForVi(enMd: string, viMd: string): { contentMd: string; restored: number } {
  const enImageLines = enMd.split("\n").filter((l) => IMAGE_LINE_RE.test(l.trim()))
  if (enImageLines.length === 0) return { contentMd: viMd, restored: 0 }
  const missing = enImageLines.filter((l) => !viMd.includes(l.trim()))
  if (missing.length === 0) return { contentMd: viMd, restored: 0 }
  // chèn theo vị trí tỷ lệ: ảnh thứ k/N của bản EN → sau block round(k/N × M) của bản VI
  const viBlocks = viMd.split(/\n{2,}/)
  let restored = 0
  for (const line of missing) {
    const k = enImageLines.indexOf(line)
    const at = Math.min(Math.max(1, Math.round(((k + 1) / enImageLines.length) * viBlocks.length)), viBlocks.length)
    // 17/11/2026: không chèn caption VI "Minh hoạ: AI tạo cho The Source" nữa (chỉ thị TB)
    viBlocks.splice(at, 0, line.trim())
    restored++
  }
  return { contentMd: viBlocks.join("\n\n"), restored }
}
