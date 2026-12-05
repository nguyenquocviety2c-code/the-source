// THE SOURCE — GỢI Ý PHÂN CHƯƠNG SÁCH (29/11/2026 · TB chỉ thị)
// Bài viết nào phù hợp chương nào thì cập nhật thẳng vào chương đấy: API trả
// điểm "khớp chủ đề" (token overlap) giữa chương và bài để sắp thứ tự ứng viên —
// TB vẫn quyết định cuối. Chỉ số=định hướng, KHÔNG dùng để tự gán hộ.
//
// Vì tiêu đề chương mô tả bằng tiếng Việt còn tiêu đề bài là tiếng Anh, điểm
// khớp tính trên 2 nguồn: (1) chương (tên + mô tả phạm vi — chứa các thuật ngữ
// HyDE/RRF/RAPTOR...), (2) các bài ĐÃ nằm trong chương (anchor chủ đề thật).

const STOP = new Set([
  // tiếng Việt
  "và", "của", "theo", "trong", "khi", "để", "các", "một", "những", "là", "có",
  "cho", "với", "từ", "này", "đó", "về", "thêm", "bài", "viết", "nếu", "được",
  "sẽ", "đã", "cũng", "như", "tại", "trên", "dưới", "qua", "ra", "nào", "vì",
  "mà", "thì", "gì", "ai", "ở", "bằng", "hơn", "kém", "bất", "kỳ", "mọi",
  // tiếng Anh
  "the", "and", "for", "with", "that", "from", "are", "was", "were", "what",
  "when", "how", "why", "which", "into", "onto", "over", "under", "about",
  "between", "among", "using", "used", "use", "can", "could", "should", "would",
  "may", "might", "will", "does", "does", "did", "its", "their", "this", "these",
  "those", "more", "most", "less", "least", "than", "then", "also", "not", "but",
  "yet", "via", "per", "each", "any", "all", "some", "such", "very", "much",
  "many", "have", "has", "had", "been", "being", "out", "our", "your", "new",
])

// Tách token: chữ Latin (kể cả tiếng Việt có dấu, đ) + số; bỏ token ≤2 ký tự
function tokenize(text: string): Set<string> {
  const out = new Set<string>()
  for (const raw of text.toLowerCase().split(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/)) {
    if (raw.length > 2 && !STOP.has(raw)) out.add(raw)
  }
  return out
}

// % token của BÀI xuất hiện trong nguồn chương (chuẩn hoá theo độ dài bài)
function coverage(articleTokens: Set<string>, source: string): number {
  const src = tokenize(source)
  if (src.size === 0 || articleTokens.size === 0) return 0
  let hit = 0
  for (const w of articleTokens) if (src.has(w)) hit++
  return Math.min(100, Math.round((hit / articleTokens.size) * 100))
}

/**
 * Điểm gợi ý 0–100: bài khớp chương bao nhiêu phần trăm.
 * @param chapterText  tên + mô tả phạm vi chương (tiếng Việt + thuật ngữ EN)
 * @param anchorText   gộp tiêu đề các bài ĐÃ nằm trong chương (anchor chủ đề)
 * @param articleText  tiêu đề + tóm tắt bài ứng viên
 */
export function suggestChapterScore(chapterText: string, anchorText: string, articleText: string): number {
  const t = tokenize(articleText)
  if (t.size === 0) return 0
  return Math.max(coverage(t, chapterText), coverage(t, anchorText))
}
