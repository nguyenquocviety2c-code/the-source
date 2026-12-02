// CHUẨN NỘI DUNG THE SOURCE (BB 26.1) — nguồn sự thật duy nhất cho độ dài + cấu trúc bài viết
// Nâng cấp theo nghiên cứu benchmark 2024–2025 (BB 26.0):
//  - Medium Data Lab: bài ~7 phút đọc đạt Total Time Reading cao nhất (~1.400–1.800 từ);
//    vùng hiệu quả 5–8 phút. Bài DS/ML thành công trên Medium đọc TB ~6,5–7 phút.
//  - Blog hiệu quả nhất: 2.566–2.736 từ TB (Orbit/HubSpot SEO 2.100–2.400).
//  - Bài 1.800–3.000 từ thu hút ~15× backlink; top-performing 5 lĩnh vực: 1.800–3.200 từ.
//  → quick 800–1.200 từ CŨ quá ngắn: không đủ chiều sâu phân tích (nhận xét TB 26.0).
//  → quick MỚI 1.600–2.200 từ (~7 phút đọc) · deep MỚI 2.400–3.200 từ (~10–13 phút).
// SERIES RAG (15/11/2026): khuôn mỗi bài 1 hệ chính + 2–3 vệ tinh × 3 lớp
// (nguyên lý → thực tế THE SOURCE → khi nào chọn) cần chiều sâu gần deep —
// tier "series" 2.200–3.200 từ, ≥10 nguồn, ảnh bìa + 2 ảnh section.
// KHÔNG hardcode con số này ở chỗ khác — mọi nơi (agent prompts, rubric, UI) import từ đây.

export type Tier = "quick" | "deep" | "series"

// Override khung độ dài RIÊNG TỪNG BÀI (BB 27 — TB chỉnh tại Cổng 2, dialog Cài đặt)
export type LengthOverride = { min: number; max: number }

// Regex ký tự tiếng Việt đặc trưng (không có trong tiếng Anh chuẩn) — dùng kiểm
// tra cơ khí “bản EN phải thuần EN” sau khi Writer viết (BB 27, yêu cầu TB 13/11)
const VI_RE = /[ăâêôơưĂÂÊÔƠƯĐđáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/
export function hasVietnamese(text: string): boolean {
  return VI_RE.test(text)
}

export type LengthSpec = {
  min: number
  max: number
  minSources: number
  readMinutes: string // hiển thị cho người đọc
  sections: string // khung số section
}

export const LENGTH_SPECS: Record<Tier, LengthSpec> = {
  quick: {
    min: 1600,
    max: 2200,
    minSources: 6,
    readMinutes: "~7 phút đọc",
    sections: "4–6 sections",
  },
  deep: {
    min: 2400,
    max: 3200,
    minSources: 10,
    readMinutes: "~10–13 phút đọc",
    sections: "6–8 sections",
  },
  series: {
    min: 2200,
    max: 3200,
    minSources: 10,
    readMinutes: "~10–13 phút đọc",
    sections: "6–8 sections",
  },
}

// sai số cho phép so với khung — DEPRECATED 02/12 theo chỉ thị TB: sàn MIN là
// cứng TUYỆT ĐỐI (thiếu dù 1 từ cũng không chấp nhận, không sai số); mốc MAX là
// mềm (vượt vẫn được). Giữ export cho tham chiếu lịch sử — KHÔNG dùng lại để gác bài.
export const LENGTH_TOLERANCE = 0.1

export function tierOf(productType: string): Tier {
  // series = kênh bài viết series RAGS (chiều sâu gần deep); book_chapter (Phase 2)
  // tạm về quick cho đến khi Book Binder hình thành chuẩn riêng
  if (productType === "deep" || productType === "series") return productType
  return "quick"
}

export function lengthSpecOf(productType: string, override?: LengthOverride | null): LengthSpec {
  const base = LENGTH_SPECS[tierOf(productType)]
  if (override && override.min > 0 && override.max >= override.min) {
    return { ...base, min: Math.round(override.min), max: Math.round(override.max) }
  }
  return base
}

// Câu chữ dùng trong prompt Writer — mô tả đầy đủ khung + yêu cầu cấu trúc
// override (BB 27): khung số từ TB tự chỉnh cho riêng bài → ghi đè min/max của tier
// Chính sách TB 02/12: sàn tối thiểu là CỨNG (không được thiếu dù 1 từ),
// mốc tối đa là MỀM (vượt để đủ chiều sâu vẫn được chấp nhận).
export function tierGuideText(productType: string, override?: LengthOverride | null): string {
  const s = lengthSpecOf(productType, override)
  return (
    `${s.min.toLocaleString("vi-VN")}–${s.max.toLocaleString("vi-VN")} từ (${s.readMinutes}, Medium Data Lab: vùng hiệu quả 5–8 phút, đỉnh ~7 phút) — ` +
    `TUYỆT ĐỐI không dưới sàn ${s.min.toLocaleString("vi-VN")} từ (thiếu dù 1 từ cũng bị viết lại — chỉ thị TB 02/12); vượt mốc ${s.max.toLocaleString("vi-VN")} để đủ nội dung vẫn được. ` +
    `≥${s.minSources} nguồn, ${s.sections}`
  )
}

// Kiểm tra khung độ dài sau khi viết (cơ khí, không dùng LLM)
export type LengthCheck = {
  wordCount: number
  tier: Tier
  min: number
  max: number
  inFrame: boolean
  ratio: number // 1.0 = đúng khung; <1 ngắn; >1 dài
  verdict: "ok" | "short" | "long"
}

export function checkLength(wordCount: number, productType: string, override?: LengthOverride | null): LengthCheck {
  const tier = tierOf(productType)
  const s = lengthSpecOf(productType, override)
  const inFrame = wordCount >= s.min && wordCount <= s.max
  const ratio = wordCount < s.min ? wordCount / s.min : wordCount > s.max ? wordCount / s.max : 1
  return {
    wordCount,
    tier,
    min: s.min,
    max: s.max,
    inFrame,
    ratio,
    verdict: inFrame ? "ok" : wordCount < s.min ? "short" : "long",
  }
}

// ── KHUNG 7 BƯỚC SẢN XUẤT (siết chặt theo TB 26.0) ──────────────────────────
// Mỗi bước có tiêu chí "đạt" riêng — reviewer đối chiếu, không bỏ bước nào.
export const PRODUCTION_STAGES = [
  {
    key: "topic",
    name: "1. Chọn đề tài",
    owner: "Scout → Cổng 1",
    pass: "Đề tài có tín hiệu trend thật (nguồn trust ≥ 0.6), nằm trong scope ML × Xã hội, chưa trùng đề tài cũ, có giá trị thực nghiệm.",
  },
  {
    key: "questions",
    name: "2. Đặt câu hỏi",
    owner: "Scout (charter) → Researcher (dàn ý)",
    pass: "1–3 câu hỏi nghiên cứu SÂU: hỏi 'vì sao / cơ chế nào / điều gì xảy ra nếu', KHÔNG hỏi yes/no hay mô tả suông. Mỗi câu hỏi mở ra ít nhất 1 hướng khai thác kiểm chứng được.",
  },
  {
    key: "explore",
    name: "3. Khai thác & đối chiếu",
    owner: "Researcher (GraphRAG 2 tầng)",
    pass: "≥6 nguồn (quick) / ≥10 nguồn (deep) trust ≥ 0.5, không rút hồi; đối chiếu nhiều góc nhìn (không one-sided); nêu được điểm bất đồng trong văn liệu.",
  },
  {
    key: "outline",
    name: "4. Dàn ý & luận điểm",
    owner: "Researcher",
    pass: "Thesis 1 câu trả lời trực tiếp câu hỏi nghiên cứu; 4–6 (quick) / 6–8 (deep) sections có logic đi từ vấn đề → bằng chứng → cơ chế → hàm ý; mỗi luận điểm gắn [n] thật.",
  },
  {
    key: "write",
    name: "5. Viết & văn phong",
    owner: "Writer",
    pass: "Mở bài nêu rõ VẤN ĐỀ và tại sao quan trọng (hook thật, không giật tít); phân tích cơ chế, không liệt kê; đoạn 2–4 câu; kết bài nêu triển vọng + giới hạn; không slop, không sáo rỗng.",
  },
  {
    key: "verify",
    name: "6. Kiểm chứng",
    owner: "Fact-checker (cơ khí) + 3 reviewer mù",
    pass: "Mọi claim có [n]; DOI sống; không rút hồi; claim ↔ nguồn cosine ≥ 0.15; không placeholder; reviewer mù chấm ≥ 8/10 trung bình.",
  },
  {
    key: "judge",
    name: "7. Phán quyết",
    owner: "Cổng 1 (TB) → Cổng 2 (TB — duyệt cuối)",
    pass: "TB đọc toàn bài, đối chiếu claim → DOI, phán quyết trước khi đăng thật. Rubric ≥ 8/10 mới lên Cổng 2.",
  },
] as const
