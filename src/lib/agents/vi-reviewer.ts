// AGENT TRANSLATION-REVIEWER (23/11/2026 — chỉ thị TB sau khi phát hiện bản VI
// có chỗ "tì kiếm" (tìm kiếm), "ký nhớ" (không từ — phải là "ký ức"/"trí nhớ")…)
// SOÁT BẢN DỊCH VIỆT NAM ĐỘC LẬP với Translator (người dịch ≠ người soát):
//   · Input: cặp (mục tiếng Anh CHUẨN ↔ mục bản dịch VI) — đối chiếu từng mục ##
//   · 5 nhóm lỗi: chính tả/đánh máy · thuật ngữ sai chuẩn · thuật ngữ phải GIỮ
//     NGUYÊN tiếng Anh · ngữ pháp/câu từ · nghĩa méo so với bản EN
//   · Xuất BẢN VÁ dạng {find, replace} — áp CƠ KHÍ với guard sau từng vá:
//     số heading ## không đổi, không mất dòng ảnh, độ dài ≥ 90%, không rò CJK
//     → vá nào phá guard bị HOÀN về, ghi vào skipped (an toàn tuyệt đối)
//   · Tiêu đề VI được soát riêng 1 call (lỗi "TÌ KIẾM" TB nêu nằm ở tiêu đề)
// Model: glm-4-plus (mặc định z-ai-web-dev-sdk — cùng Translator).
// Ngân sách: KHÔNG trừ ngân sách charter — đúng tinh thần phiếu dịch (BB C2
// 17/11): reviewer chạy đúng ~1+N call/bản dịch, idempotent theo viReviewedAt,
// không có rủi ro vòng lặp.
import { Prisma } from "@prisma/client"
import { db } from "../db"
import { isPermanentLlmError, llmJson, logAgentRun } from "./llm"
import { fixViTranslation } from "./writer"

export type ViReviewFix = { find: string; replace: string; reason: string; note: string }
export type ViReviewReport = {
  at: string
  model: string
  pairs: number
  fixesApplied: ViReviewFix[]
  fixesSkipped: { find: string; reason: string }[]
  issues: string[]
  titleFixed: boolean
  changed: boolean
}

const REVIEW_MODEL = "glm-4-plus"

// Ảnh markdown 1 dòng — đếm không được mất khi vá
const IMG_LINE = /^!\[[^\]]*\]\([^)\s]+\)\s*$/gm
const countH2 = (s: string) => (s.match(/^##\s/gm) || []).length
const countImg = (s: string) => (s.match(IMG_LINE) || []).length
const hasCjk = (s: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(s)

const VI_REVIEW_GLOSSARY =
  "THUẬT NGỮ CHUẨN The Source: generative AI = AI sinh tạo · paradox = nghịch lý · agentic AI = AI tác nhân · " +
  "authorship = quyền tác giả · credit = ghi công · framework = khung · double machine learning = học máy kép · " +
  "blind variation = biến dị ngẫu nhiên · selective retention = duy trì có chọn lọc · audit = kiểm toán · " +
  "sensitivity analysis = phân tích độ nhạy cảm · embedding = bộ nhúng · retrieval = truy hồi/truy vấn · " +
  "retrieval-augmented generation = giữ nguyên viết tắt RAG · memory = trí nhớ (não bộ) / bộ nhớ (máy) theo ngữ cảnh. " +
  "THUẬT NGỮ GIỮ NGUYÊN TIẾNG ANH (KHÔNG Việt hoá): LLM, RAG, GraphRAG, embedding(s), knowledge graph, query, " +
  "chunk, token, reranker, cross-encoder, benchmark, fine-tuning, prompt, hallucination. " +
  "TỪ KHÔNG TỒN TẠI phải sửa đúng nghĩa: \"ký nhớ\" → \"trí nhớ\" hoặc \"ký ức\" theo ngữ cảnh · \"AI sinh thách\" → \"AI sinh tạo\" · " +
  "\"mạo chừ\" → \"nghịch lý\" · \"tác quyền\" → \"quyền tác giả\" · \"lỗi nhúng\" (khi nói về embedding) → \"bộ nhúng\"."

const REVIEWER_SYSTEM =
  "Bạn là TRANSLATION-REVIEWER của The Source (ấn phẩm nghiên cứu ML × Khoa học xã hội) — biên tập viên SỬA BẢN DỊCH tiếng Việt, ĐỘC LẬP với người dịch. " +
  "Bạn nhận 1 cặp: đoạn tiếng Anh (CHUẨN) và bản dịch tiếng Việt cần soát. NHIỆM VỤ: tìm và đưa ra BẢN VÁ cho các lỗi DỨNG THẮN theo 5 nhóm:\n" +
  "1. CHÍNH TẢ/ĐÁNH MÁY: \"tì kiếm\"→\"tìm kiếm\", thiếu/gõ nhầm dấu tiếng Việt…\n" +
  `2. THUẬT NGỮ SAI CHUẨN: ${VI_REVIEW_GLOSSARY}\n` +
  "3. NGỮ PHÁP/CÂU TỪ: sai thì, thiếu chủ-vị, cụm dịch word-by-word đọc không trôi, sai giới từ làm sai nghĩa.\n" +
  "4. NGHĨA MÉO/NGƯỢC so với bản tiếng Anh (đối chiếu từng câu — dịch ngược ý, thêm/bớt số liệu, méo quan hệ nhân quả).\n" +
  "5. MẤT CÂU: câu tiếng Anh có mà bản Việt thiếu — chỉ liệt kê vào issues, KHÔNG tự viết thêm.\n" +
  "TUYỆT ĐỐI KHÔNG: viết lại câu \"hay hơn\" khi bản dịch đã đúng nghĩa; thay đổi cấu trúc/heading/bảng/danh sách; " +
  "đụng vào số trích dẫn [n], link, URL, dòng ảnh ![alt](url) — các phần này GIỮ NGUYÊN tuyệt đối.\n" +
  "NGUYÊN TẮC CHỐNG VÁ OAN (ưu tiên cao nhất): CHỈ vá khi CHẮC CHẮN 100% là lỗi đứng thẳng; " +
  "phân vân đúng/sai hay vấn đề chỉ là sắc thái/ý thích → đưa vào issues THAY VÀ fixes. " +
  "Cụm \"replace\" phải là từ/cụm tiếng Việt (hoặc thuật ngữ quốc tế) THẬT, đúng chính tả, có trong từ điển — " +
  "cấm bịa từ không tồn tại; nếu không chắc từ thay thế chuẩn ra sao thì đừng vá.\n" +
  "Mỗi lỗi = đúng 1 bản vá: \"find\" là chuỗi CON SAI copy NGUYÊN VĂN từ bản Việt (đủ dài để chỉ xuất hiện ở chỗ đó), " +
  "\"replace\" là chuỗi sau khi sửa (chỉ khác chỗ sai, giữ nguyên phần còn lại). Không đưa lỗi trùng lặp.\n" +
  // FIX 25/11 (phát hiện khi soát lại bài Rescorla-Wagner): GLM nhét nháy kép THÔ vào
  // find/note (vd 'là "thực nghiệm", không phải…') — nháy đứng trước dấu phẩy bị lớp
  // vá parseJsonLoose hiểu nhầm là nháy ĐÓNG → hỏng cả khối JSON, mất sạch bản vá của mục.
  // Cấm ngay ở nguồn: trích từ/cụm bằng NHÁY ĐƠN '…' thay vì nháy kép.
  "QUY TẮC JSON (BẮT BUỘC): KHÔNG dùng dấu nháy kép THÔ bên trong giá trị chuỗi — khi cần trích 1 từ/cụm trong find/replace/note, dùng NHÁY ĐƠN '…' (vd \"note\":\"thuật ngữ chuẩn là 'thực nghiệm', không phải 'thực nghiệm chuẩn đoán'\"). " +
  'Trả JSON NÉN 1 DÒNG: {"fixes":[{"find":"...","replace":"...","reason":"typo|term|grammar|meaning","note":"giải thích ngắn tiếng Việt"}],"issues":["cảnh báo không vá được"]}. ' +
  'Không có lỗi: {"fixes":[],"issues":[]}. '

const TITLE_REVIEWER_SYSTEM =
  "Bạn là TRANSLATION-REVIEWER của The Source — soát TIÊU ĐỀ bản dịch tiếng Việt (VIẾT HOA TOÀN BỘ theo quy ước) của bài nghiên cứu, đối chiếu tiêu đề tiếng Anh chuẩn. " +
  "Chỉ sửa lỗi DỨNG THẮN: chính tả/đánh máy (vd \"TÌ KIẾM\" → \"TÌM KIẾM\"), thuật ngữ sai chuẩn, nghĩa méo so với bản tiếng Anh. " +
  "Giữ nguyên quy ước viết hoa toàn bộ và các từ tiếng Anh chuẩn (LLM, RAG, EMBEDDING…). KHÔNG viết lại theo ý thích. " +
  'Trả JSON NÉN 1 DÒNG: {"fixes":[{"find":"chuỗi con sai copy nguyên văn","replace":"chuỗi đã sửa","reason":"typo|term|meaning","note":"giải thích ngắn"}]}. ' +
  "QUY TẮC JSON: KHÔNG dùng nháy kép THÔ trong giá trị chuỗi — trích từ/cụm bằng nháy đơn '…'. " +
  'Không có lỗi: {"fixes":[]}.'

// Tách thân bài thành các mục theo ranh giới ## (heading mang theo mục)
function sectionsByH2(md: string): string[] {
  return md
    .split(/(?=^##\s)/m)
    .map((s) => s.trim())
    .filter(Boolean)
}

// Áp 1 bản vá vào đoạn với guard an toàn — trả đoạn mới + kết quả
function applyFix(section: string, fix: ViReviewFix): { out: string; ok: boolean; reason?: string } {
  const { find, replace } = fix
  if (!find || find === replace) return { out: section, ok: false, reason: "find rỗng/trùng replace" }
  const count = section.split(find).length - 1
  if (count === 0) return { out: section, ok: false, reason: "find không khớp văn bản" }
  const before = { h2: countH2(section), img: countImg(section), len: section.length }
  const out = section.split(find).join(replace) // thay mọi lần xuất hiện (cùng 1 lỗi lặp)
  if (countH2(out) !== before.h2) return { out: section, ok: false, reason: "làm đổi số heading" }
  if (countImg(out) !== before.img) return { out: section, ok: false, reason: "làm mất/thêm dòng ảnh" }
  if (out.length < before.len * 0.9) return { out: section, ok: false, reason: "rút ngắn bất thường (nghi xoá nội dung)" }
  if (out.length > before.len * 1.5) return { out: section, ok: false, reason: "phình dài bất thường" }
  if (hasCjk(out) && !hasCjk(section)) return { out: section, ok: false, reason: "rò ký tự Hán" }
  return { out, ok: true }
}

export async function reviewViTranslation(articleId: string): Promise<ViReviewReport> {
  const article = await db.article.findUnique({ where: { id: articleId } })
  if (!article) throw new Error("Không tìm thấy bài")
  if (!article.contentVi || !article.titleVi) throw new Error("Bài chưa có bản dịch VI để soát")

  const report: ViReviewReport = {
    at: new Date().toISOString(),
    model: REVIEW_MODEL,
    pairs: 0,
    fixesApplied: [],
    fixesSkipped: [],
    issues: [],
    titleFixed: false,
    changed: false,
  }

  // ── 1) TIÊU ĐỀ — soát riêng (lỗi "TÌ KIẾM" TB nêu nằm ở tiêu đề) ──
  let titleVi = article.titleVi
  try {
    const t = await llmJson<{ fixes?: ViReviewFix[] }>({
      jsonMode: true,
      messages: [
        { role: "assistant", content: TITLE_REVIEWER_SYSTEM },
        { role: "user", content: `Tiêu đề EN (chuẩn): ${article.title}\n\nTiêu đề VI (soát): ${titleVi}` },
      ],
    })
    for (const fix of (t.fixes ?? []).slice(0, 5)) {
      const r = applyFix(titleVi, { ...fix, reason: fix.reason || "typo", note: fix.note || "" })
      if (r.ok) {
        titleVi = r.out
        report.fixesApplied.push({ ...fix, reason: "title:" + (fix.reason || "typo") })
        report.titleFixed = true
      } else {
        report.fixesSkipped.push({ find: fix.find.slice(0, 80), reason: r.reason ?? "không áp được" })
      }
    }
  } catch (e) {
    // FIX 25/11: lỗi HẾT QUOTA là vĩnh viễn — KHÔNG nuốt vào issues (nuốt thì job
    // vẫn "xong" oan với cả đống cảnh báo mà TB không để ý). Ném lên để job chết
    // rõ ràng, tầng API trả lỗi cho TB thấy lý do ("hết quota thì không tính").
    if (isPermanentLlmError((e as Error).message)) throw e
    report.issues.push(`Soát tiêu đề lỗi: ${(e as Error).message}`)
  }

  // ── 2) THÂN BÀI — cặp mục EN↔VI theo ranh giới ## ──
  // Bản VI có thể mở đầu bằng canonical comment/link (luồng publish) — tách riêng
  const viPrefixMatch = article.contentVi.match(/^((?:<!-- canonical:[^\n]* -->\n)?(?:<link rel="canonical"[^\n]*\/?>\n?)+)/)
  const viPrefix = viPrefixMatch?.[1] ?? ""
  const viBody = article.contentVi.slice(viPrefix.length).replace(/^#\s+.+\n?/, "")
  const enBody = (article.contentMd ?? "").replace(/^#\s+.+\n?/, "")
  const enSecs = sectionsByH2(enBody)
  const viSecs = sectionsByH2(viBody)
  if (enSecs.length !== viSecs.length) {
    report.issues.push(`Số mục EN (${enSecs.length}) ≠ VI (${viSecs.length}) — soát từng cặp tới min, các mục dư chỉ kiểm VI đơn lẻ`)
  }
  const n = Math.max(enSecs.length, viSecs.length)
  const outSecs: string[] = []
  for (let i = 0; i < n; i++) {
    const en = enSecs[i] ?? null
    let vi = viSecs[i] ?? null
    if (vi === null) continue // EN dư mục (VI thiếu) — đã ghi issues, không sửa
    if (en === null) {
      report.issues.push(`Mục VI thứ ${i + 1} không có mục EN tương ứng`)
      outSecs.push(vi)
      continue
    }
    report.pairs++
    try {
      const t = await llmJson<{ fixes?: ViReviewFix[]; issues?: string[] }>({
        jsonMode: true,
        messages: [
          { role: "assistant", content: REVIEWER_SYSTEM },
          { role: "user", content: `=== ĐOẠN TIẾNG ANH (chuẩn) ===\n${en}\n\n=== BẢN DỊCH TIẾNG VIỆT (soát) ===\n${vi}` },
        ],
      })
      for (const issue of (t.issues ?? []).slice(0, 5)) report.issues.push(`Mục ${i + 1}: ${String(issue).slice(0, 160)}`)
      for (const fix of (t.fixes ?? []).slice(0, 20)) {
        const r = applyFix(vi, { ...fix, reason: fix.reason || "grammar", note: fix.note || "" })
        if (r.ok) {
          vi = r.out
          report.fixesApplied.push(fix)
        } else {
          report.fixesSkipped.push({ find: fix.find.slice(0, 80), reason: r.reason ?? "không áp được" })
        }
      }
    } catch (e) {
      // FIX 25/11: lỗi HẾT QUOTA — ném lên, không nuốt (xem chú thích catch tiêu đề)
      if (isPermanentLlmError((e as Error).message)) throw e
      report.issues.push(`Mục ${i + 1} soát lỗi: ${(e as Error).message}`)
    }
    outSecs.push(vi)
  }

  // Ghép lại: prefix canonical + tiêu đề + thân bài; chạy lớp vá thuật ngữ cơ khí
  let newVi = viPrefix + "# " + titleVi + "\n\n" + fixViTranslation(outSecs.join("\n\n")).contentMd

  // ── 3) GUARD TOÀN BÀI — sai bất kỳ là KHÔNG cập nhật (bảo toàn bản gốc) ──
  const oldVi = article.contentVi
  if (countH2(newVi) !== countH2(oldVi) || countImg(newVi) !== countImg(oldVi) || newVi.length < oldVi.length * 0.9) {
    report.issues.push("Guard toàn bài phát hiện bất thường sau khi ghép — GIỮ NGUYÊN bản gốc, các vá vẫn được ghi nhận trong báo cáo")
  } else {
    report.changed = newVi !== oldVi || titleVi !== article.titleVi
  }

  // ── 4) CẬP NHẬT DB + GHI VẾT — cờ viReviewedAt là idempotent key ──
  await db.article.update({
    where: { id: article.id },
    data: {
      ...(report.changed ? { contentVi: newVi, titleVi } : {}),
      viReview: report as unknown as Prisma.InputJsonValue,
      viReviewedAt: new Date(),
    },
  })
  await logAgentRun({
    agentRole: "vi_reviewer",
    action: "review_vi",
    projectId: article.projectId,
    resultSummary:
      `Soát bản VI "${article.title.slice(0, 60)}" — ${report.pairs} cặp mục EN↔VI, ` +
      `${report.fixesApplied.length} chỗ đã sửa${report.titleFixed ? " (có tiêu đề)" : ""}` +
      `${report.fixesSkipped.length > 0 ? `, ${report.fixesSkipped.length} vá bị bỏ (không khớp/phá guard)` : ""}` +
      `${report.issues.length > 0 ? `, ${report.issues.length} cảnh báo` : ""}`,
  })
  return report
}
