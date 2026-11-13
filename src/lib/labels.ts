// THE SOURCE — nhãn hiển thị VN cho domain + trạng thái (BB 24.7 tách từ config.ts)
// Module THUẦN DỮ LIỆU — client component import được: config.ts giờ phụ thuộc
// env-file.ts (đọc .env qua fs) nên không được kéo vào bundle client nữa.
export const DOMAIN_LABELS: Record<string, string> = {
  formal: "Hình thức",
  life: "Sự sống",
  social: "Xã hội",
  applied: "Ứng dụng",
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
