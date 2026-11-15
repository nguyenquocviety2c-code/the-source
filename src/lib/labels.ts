// THE SOURCE — nhãn hiển thị VN cho domain + trạng thái (BB 24.7 tách từ config.ts)
// Module THUẦN DỮ LIỆU — client component import được: config.ts giờ phụ thuộc
// env-file.ts (đọc .env qua fs) nên không được kéo vào bundle client nữa.
export const DOMAIN_LABELS: Record<string, string> = {
  formal: "Hình thức",
  life: "Sự sống",
  social: "Xã hội",
  applied: "Ứng dụng",
}

// ── CỜ LĨNH VỰC (tab Blogger · 11/2026) ────────────────────────────────────
// TB chọn 1–4 cờ cho từng bài (dialog Cài đặt tại Cổng 2); publisher gắn nhãn
// EN tương ứng lên Blogger — theme có 4 tab lọc đúng theo nhãn này:
//   Khoa học xã hội / Khoa học sự sống / Khoa học ứng dụng / Khoa học máy tính & AI.
// Khoá cờ = khoá domain sẵn có để mặc định kế thừa tự nhiên từ đề tài.
export const CATEGORY_KEYS = ["social", "life", "applied", "formal"] as const
export type CategoryKey = (typeof CATEGORY_KEYS)[number]

export const CATEGORY_LABELS: Record<CategoryKey, { vi: string; en: string }> = {
  social: { vi: "Khoa học xã hội", en: "Social Sciences" },
  life: { vi: "Khoa học sự sống", en: "Life Sciences" },
  applied: { vi: "Khoa học ứng dụng", en: "Applied Sciences" },
  formal: { vi: "Khoa học máy tính & AI", en: "Computer Science" },
}

// Chuẩn hoá mảng cờ lưu trong Article.categories (Json) — bỏ khoá lạ, đi trùng.
export function parseCategories(raw: unknown): CategoryKey[] {
  if (!Array.isArray(raw)) return []
  const seen: CategoryKey[] = []
  for (const v of raw) {
    if (typeof v === "string" && (CATEGORY_KEYS as readonly string[]).includes(v)) {
      const k = v as CategoryKey
      if (!seen.includes(k)) seen.push(k)
    }
  }
  return seen
}

export const STATUS_LABELS: Record<string, string> = {
  draft: "Bản nháp",
  citation_checked: "Đã kiểm trích dẫn",
  board_review: "Ban biên tập chấm",
  pending_gate2: "Chờ Cổng 2",
  approved: "Đã duyệt",
  scheduled: "Đã lên lịch",
  published: "Đã đăng",
  rejected: "Từ chối",
  revision: "Yêu cầu sửa",
  pending_gate1: "Chờ Cổng 1",
  active: "Đang chạy",
  in_review: "Đang bàn giao",
  delivered: "Đã giao",
  archived: "Lưu trữ",
  paused: "Tạm dừng",
  planned: "Kế hoạch",
  blocked: "Bị chặn",
  queued: "Xếp hàng",
  running: "Đang chạy",
  done: "Xong",
  failed: "Lỗi",
  skipped: "Bỏ qua",
  pending: "Chờ duyệt",
  approve: "Duyệt",
  reject: "Từ chối",
  request_changes: "Yêu cầu sửa",
}

// ── MODULE Ý TƯỞNG (16/11/2026) — ngân hàng câu hỏi mở cho nghiên cứu tiếp theo
export const IDEA_STATUSES = ["new", "exploring", "converted", "dismissed"] as const
export type IdeaStatus = (typeof IDEA_STATUSES)[number]

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  new: "Mới",
  exploring: "Đang khai thác",
  converted: "Đã thành đề tài",
  dismissed: "Đã gác lại",
}

export const IDEA_ORIGIN_LABELS: Record<string, string> = {
  article: "Từ bài viết",
  tb: "TB thêm",
  series: "Kế hoạch series",
}
