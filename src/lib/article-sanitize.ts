// SANITIZER NỘI DUNG BÀI (17/11/2026 — chỉ thị TB):
//   1) BỎ caption dưới ảnh: "*Illustration: AI-generated for The Source*"
//      và bản VI "*Minh hoạ: AI tạo cho The Source*".
//   2) BỎ trọn mục "## AI disclosure" / "## AI Disclosure" / "## Tuyên bố AI"
//      (heading + nội dung đến hết mục, KHÔNG đụng các mục khác).
// Idempotent — chạy nhiều lần cho cùng kết quả. Áp ở 3 tầng phòng thủ:
// read (gates/articles API) · translate (trước khi dịch + khi trả cache) ·
// publish (articleBodyHtml trước khi render HTML lên Medium/Blogger).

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
