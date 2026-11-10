// THE SOURCE — cấu hình + swap-provider layer (Blueprint mục 8, 18.4)
// Mọi khoá chỉ đọc từ env (sandbox secrets) — không vào DB, không vào repo (BB 3.11)

export const config = {
  // ── Embed swap-provider (BB 4.9, 17.1 A1): 1 model duy nhất cho toàn kho MVP
  embed: {
    get provider(): "local" | "nim" {
      return (process.env.EMBED_PROVIDER as "local" | "nim") || "local"
    },
    get model(): string {
      if (process.env.EMBED_MODEL) return process.env.EMBED_MODEL
      return this.provider === "nim" ? "nvidia/nemotron-3.5-embed-1b" : "local-hash-v1"
    },
    get dim(): number {
      const d = parseInt(process.env.EMBED_DIM || "", 10)
      return Number.isFinite(d) && d > 0 ? d : this.provider === "nim" ? 2048 : 512
    },
    get nimKey(): string | undefined {
      return process.env.NIM_API_KEY
    },
  },

  // ── Xuất bản: dry-run là MẶC ĐỊNH (acceptance 13.7); live khi TB bật PUBLISH_DRY_RUN=0 sau khi cấp token
  get publishDryRun(): boolean {
    return (process.env.PUBLISH_DRY_RUN || "1") !== "0"
  },

  // ── TB session
  get tbPassword(): string {
    return process.env.TB_PASSWORD || "thesource2026"
  },
  get sessionSecret(): string {
    return process.env.SESSION_SECRET || "the-source-local-session-secret"
  },

  // ── API keys (chỉ tình trạng — giá trị thật nằm env sandbox)
  get openalexKey(): string | undefined {
    return process.env.OPENALEX_API_KEY
  },
  get mediumToken(): string | undefined {
    return process.env.MEDIUM_TOKEN
  },
  get googleClientId(): string | undefined {
    return process.env.GOOGLE_CLIENT_ID
  },
  get googleRefreshToken(): string | undefined {
    return process.env.GOOGLE_REFRESH_TOKEN
  },
  get githubPat(): string | undefined {
    return process.env.GITHUB_PAT
  },
  get politeMailto(): string {
    return process.env.CONTACT_EMAIL || "the-source-research@proton.me"
  },
}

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
