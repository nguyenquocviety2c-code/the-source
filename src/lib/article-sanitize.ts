// SANITIZER NỘI DUNG BÀI (17/11/2026 — chỉ thị TB):
//   1) BỎ caption dưới ảnh: "*Illustration: AI-generated for The Source*"
//      và bản VI "*Minh hoạ: AI tạo cho The Source*".
//   2) BỎ trọn mục "## AI disclosure" / "## AI Disclosure" / "## Tuyên bố AI"
//      (heading + nội dung đến hết mục, KHÔNG đụng các mục khác).
// Idempotent — chạy nhiều lần cho cùng kết quả. Áp ở 3 tầng phòng thủ:
// read (gates/articles API) · translate (trước khi dịch + khi trả cache) ·
// publish (articleBodyHtml trước khi render HTML lên Medium/Blogger).
//
// 23/11/2026 (TB báo bài RAGS-01 "Why LLM-Generated Document Embeddings…" hiện
// dạng Markdown thô): GLM thi thoảng bọc TOÀN BỘ bài trả lời trong 1 code fence
// "```markdown … ```" — Writer lưu thẳng vào contentMd → cả bài thành 1 khối
// code khổng lồ ở Cổng 2. Translator đã có lớp lột fence riêng (writer.ts);
// giờ nâng cấp thành hàm dùng chung + wired ở Writer, Enricher và mọi tầng đọc.
export type SanitizeReport = { captions: number; disclosures: number }

// Dòng caption cần bỏ (không dùng cờ g — match từng dòng qua .test() an toàn)
const CAPTION_LINE_RE =
  /^\s*\*(?:Illustration: AI-generated for The Source|Minh ho[ạa]: AI tạo cho The Source)\*\s*$/i

// Heading mở đầu mục disclosure cần bỏ (EN lẫn bản dịch VI)
const DISCLOSURE_HEADING_RE = /^\s*##\s+(?:AI disclosure|Tuyên bố AI)\s*$/i

export function stripBannedParts(md: string): { contentMd: string; report: SanitizeReport } {
  if (!md) return { contentMd: md, report: { captions: 0, disclosures: 0 } }
  const lines = md.split("\n")
  const kept: string[] = []
  let inDisclosure = false
  let captions = 0
  let disclosures = 0
  for (const line of lines) {
    if (DISCLOSURE_HEADING_RE.test(line)) {
      inDisclosure = true
      disclosures++
      continue
    }
    if (inDisclosure) {
      if (/^\s*##\s/.test(line)) inDisclosure = false // mục kế bắt đầu → giữ dòng này
      else continue // còn trong mục disclosure → bỏ
    }
    if (CAPTION_LINE_RE.test(line)) {
      captions++
      continue
    }
    kept.push(line)
  }
  // Dọn vết xoá: ≥3 dòng trống liên tiếp → 2 (đoạn văn); gọt đầu/đuôi thừa
  let out = kept.join("\n").replace(/\n{3,}/g, "\n\n")
  // Xoá cặp dòng trống tạo thành ngay sau dòng ảnh (ảnh thành khối riêng, gọn)
  out = out.replace(/(!\[[^\]]*\]\([^)\s]+\))\n{2,}/g, "$1\n\n")
  return { contentMd: out, report: { captions, disclosures } }
}

// Bản tóm tắt ngắn để ghi log AgentRun khi dọn hàng loạt
export function sanitizeSummary(report: SanitizeReport): string {
  const parts: string[] = []
  parts.push(`${report.captions} caption ảnh`)
  parts.push(`${report.disclosures} mục AI disclosure`)
  return `đã bỏ ${parts.join(" + ")}`
}

// ── CHỐNG BỌC FENCE TOÀN BÀI (23/11/2026) ─────────────────────────────────────
// GLM thỉnh thoảng trả cả bài trong 1 code fence: dòng đầu "```markdown" (hoặc
// bare ```) và dòng cuối "```". Lột wrapper đó. AN TOÀN CHỐNG LỘT NHẦM code
// block thật đứng đầu bài: chỉ lột khi (a) fence mở nằm ở dòng không trống
// ĐẦU TIÊN của văn bản, (b) dòng không trống CUỐI CÙNG là fence đóng, và
// (c) dòng không trống ngay sau fence mở là heading # — bài của Writer luôn
// mở bằng "# Tiêu đề", còn code block thật (```python…) thì dòng kế là code.
const OPEN_FENCE_RE = /^\s*(`{3,})(?:markdown|md|text|plaintext)?\s*$/i
const CLOSE_FENCE_RE = /^\s*`{3,}\s*$/

export function stripWrapperFence(md: string): { contentMd: string; stripped: boolean } {
  if (!md) return { contentMd: md, stripped: false }
  const lines = md.split("\n")
  let start = 0
  while (start < lines.length && lines[start].trim() === "") start++
  let end = lines.length - 1
  while (end > start && lines[end].trim() === "") end--
  if (end - start < 2) return { contentMd: md, stripped: false } // quá ngắn — không thể là bài bọc fence
  if (!OPEN_FENCE_RE.test(lines[start])) return { contentMd: md, stripped: false }
  if (!CLOSE_FENCE_RE.test(lines[end])) return { contentMd: md, stripped: false }
  let first = start + 1
  while (first < end && lines[first].trim() === "") first++
  if (first >= end || !/^#{1,6}\s/.test(lines[first])) return { contentMd: md, stripped: false }
  const inner = lines.slice(start + 1, end).join("\n").trim()
  if (!inner) return { contentMd: md, stripped: false }
  return { contentMd: inner, stripped: true }
}

// Gộp mọi lớp dọn nội dung cho TẦNG ĐỌC (gates/publish/translate): lột fence
// wrapper trước, rồi bỏ caption + mục disclosure. Idempotent.
export function sanitizeArticleMd(md: string): {
  contentMd: string
  report: SanitizeReport
  fenceStripped: boolean
} {
  const unfenced = stripWrapperFence(md || "")
  const r = stripBannedParts(unfenced.contentMd)
  return { contentMd: r.contentMd, report: r.report, fenceStripped: unfenced.stripped }
}
