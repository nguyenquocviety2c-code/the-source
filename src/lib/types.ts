// API contract — shared types giữa backend routes và 6 màn hình
export type ReviewCard = {
  reviewer: string
  total: number
  verdict: boolean
  scores: Record<string, unknown> & { fatal?: string[] }
  notes: string | null
  createdAt: string
}

export type ClaimCard = {
  citationNo: number
  claimText: string | null
  roleInArg: string | null
  sourceTitle: string
  doi: string | null
  doiUrl: string | null
  venue: string | null
  pubYear: number | null
  trustScore: number | null
  retracted: boolean
  sourceKind: string | null
}

export type CharterCard = {
  projectId: string
  code: string
  title: string | null
  domain: string
  charterNote: string | null
  researchQuestions: { q: string; type: string }[]
  scopeIn: string
  scopeOut: string
  keywords: string[]
  productType: string
  seedSources: { title: string; doi: string | null; why: string }[]
  milestones: { name: string; target: string; done: boolean }[]
  llmBudget: number
  llmUsed: number
  createdAt: string
  gate: { decision: string; note: string | null; decidedAt: string | null } | null
  // BB 27 · UI-28 — cài đặt đề tài (dialog Cài đặt tại Cổng 1): khung số từ,
  // câu hỏi nghiên cứu, ý khai thác, ghi chú TB — pipeline dùng khi triển khai đề tài
  settings: ArticleSettings
  // SÁCH · nút Dự án tại Cổng 1 — đề tài được gán vào cuốn sách nào (+ chương chọn
  // sẵn; chapter null = khi bài duyệt Cổng 2 agent tự chọn chương khớp chủ đề)
  book: { id: string; title: string } | null
  chapter: { id: string; title: string } | null
}

export type ArticleCard = {
  articleId: string
  title: string
  slug: string
  summary: string | null
  tier: string
  lang: string
  status: string
  wordCount: number | null
  projectCode: string | null
  domain: string | null
  // Cờ lĩnh vực (tab Blogger): social|life|applied|formal — mặc định [domain],
  // TB chỉnh nhiều cờ tại Cổng 2; publisher gắn nhãn EN tương ứng từng cờ.
  categories: string[]
  createdAt: string
  contentPreview: string | null
  contentMd: string | null
  reviews: ReviewCard[]
  avgScore: number | null
  claims: ClaimCard[]
  writtenBy: { id: string; role: string; action: string; at: string } | null
  // BB 27 — Cài đặt riêng bài (dialog Cài đặt tại Cổng 2): backend luôn trả bản
  // đã chuẩn hoá (điền sẵn mặc định tier / câu hỏi charter / heading các section)
  // nên UI mở dialog là có ngay giá trị để sửa.
  settings: ArticleSettings
  // K3 (04/12) — điểm kiểm định cơ khí lần fact_check gần nhất (DOI sống · rút
  // hồi · cosine claim↔nguồn — 0 LLM), đọc từ article.settings.factcheck;
  // null = bài chạy trước 04/12 chưa có tóm tắt (lượt factcheck kế tiếp sẽ ghi).
  factcheck: { at: string; claims: number; pass: number; warn: number; fail: number; avgSupport: number | null } | null
}

// Cấu trúc cài đặt từng bài — TB thêm/bớt/chỉnh trước khi phán quyết Cổng 2.
// savedAt = null nghĩa là TB chưa từng lưu → UI prefill mặc định (nhưng vẫn cho Lưu).
export type ArticleSettings = {
  savedAt: string | null
  lengthMin: number // khung số từ — mặc định theo tier
  lengthMax: number
  questions: string[] // câu hỏi bài viết trả lời — mặc định từ charter
  angles: string[] // ý/vấn đề khai thác xoay quanh chủ đề — mặc định từ heading section
  notes: string // ghi chú/gợi ý của TB cho Writer khi viết lại
}

export type GatesResponse = {
  gate1: CharterCard[]
  gate2: ArticleCard[]
  gate3: unknown[]
  gate3Note: string
}

// K4 (04/12 — đánh giá kiến trúc) — GET /api/metrics: đo lường vận hành thật
// tổng hợp từ 2 nguồn: (1) bộ đếm in-process trong llm.ts (từ lúc boot server);
// (2) DB — ngân sách LLM theo dự án, thời gian từng loại bước pipeline 7 ngày
// (JobStep startedAt/finishedAt), kho đánh giá RetrievalEval, hội đồng 30 ngày.
export type MetricsResponse = {
  llmProcess: { bootAt: string; calls: number; ok: number; failed: number; avgMs: number | null; maxMs: number; lastAt: string | null }
  llmBudget: { used: number; budget: number; projects: { code: string; used: number; budget: number }[] }
  steps: { name: string; n: number; medianMs: number; avgMs: number }[]
  evals: { golden: number; shadow: number; lastGoldenAt: string | null; lastGoldenRunId: string | null }
  reviews: { n30d: number; articles: number; avgTotal: number | null; passRate: number | null }
}

export type LibraryItem = {
  id: string
  slug: string
  title: string
  summary: string | null
  tier: string
  lang: string
  status: string
  platforms: string[]
  projectCode: string | null
  domain: string | null
  wordCount: number | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type LibraryResponse = {
  articles: LibraryItem[]
  total: number
}

export type ArticleDetail = {
  id: string
  slug: string
  title: string
  summary: string | null
  tier: string
  lang: string
  status: string
  wordCount: number | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  githubPath: string | null
  contentMd: string | null
  appendix: unknown
  projectCode: string | null
  domain: string | null
  parent: { slug: string; title: string } | null
  translations: { slug: string; title: string; lang: string }[]
  sources: ClaimCard[]
  reviews: ReviewCard[]
  publish: { platform: string; status: string; plannedAt: string; publishedAt: string | null; canonicalUrl: string | null; note: string | null }[]
  metrics: { platform: string; metricDate: string; views: number; reads: number; engagements: number; followers: number; earnings: number }[]
}

export type ProjectCard = {
  id: string
  code: string
  title: string | null
  domain: string
  status: string
  researchQuestions: { q: string; type: string }[]
  scopeIn: string
  scopeOut: string
  keywords: string[]
  productType: string
  seedSources: { title: string; doi: string | null; why: string }[]
  milestones: { name: string; target: string; done: boolean }[]
  llmBudget: number
  llmUsed: number
  charterNote: string | null
  postmortem: string | null
  createdAt: string
  approvedAt: string | null
  archivedAt: string | null
  gate: { decision: string; note: string | null; decidedAt: string | null } | null
  articles: { id: string; slug: string; title: string; status: string; tier: string; lang: string }[]
  agentRuns: { id: string; agentRole: string; action: string; resultSummary: string | null; createdAt: string }[]
}

export type ProjectsResponse = {
  pending: ProjectCard[]
  active: ProjectCard[]
  archived: ProjectCard[]
}

// ── GIÁ SÁCH (28/11/2026 · TB chỉ thị) — module Dự án = tập hợp các dự án có
// kế hoạch chuyển thành sách. 29/11/2026 — tái cấu trúc THEO CHƯƠNG THỰC SỰ:
// mỗi sách chia thành các chương chủ đề (Chapter), bài phù hợp chương nào được
// gán thẳng vào chương đó (Article.chapterId); một chương gom NHIỀU bài, khi đủ
// tích luỹ mới bước vào biên tập. Thống kê tổng từ + quy đổi trang sách luôn sẵn.
export type BookChapterArticle = {
  id: string
  slug: string
  title: string
  status: string
  tier: string
  lang: string
  wordCount: number | null
  avgScore: number | null // điểm hội đồng 3 reviewer — ngưỡng đạt: TRÊN 8
  viReady: boolean // đã có bản dịch VI (dịch xong là dùng — VI-REVIEWER đã bỏ 29/11, TB trực tiếp biên tập)
  createdAt: string
  chapterOrder: number | null
}

export type BookChapter = {
  id: string
  title: string
  description: string | null
  order: number
  articles: BookChapterArticle[] // bài đã gán vào chương (xếp theo chapterOrder)
}

export type BookArticleCandidate = {
  id: string
  slug: string
  title: string
  status: string
  wordCount: number | null
  projectCode: string | null
  summary: string | null
  suggestScore: number // điểm gợi ý khớp chủ đề với chương đang gán (0–100)
}

export type BookCard = {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string | null
  domain: string
  coverImage: string | null
  status: string
  createdAt: string
  chapterCount: number // tổng số chương
  articleCount: number // số bài đã gán vào các chương (không tính từ chối)
  publishedCount: number // số bài đã xuất bản/lên lịch
  totalWords: number // tổng số từ của các bài đã gán (bỏ bài từ chối)
  estimatedPages: number // quy đổi trang sách @300 từ/trang
  totalWordsPublished: number // tổng số từ của riêng bài đã đăng
  chapters: BookChapter[]
}

export type BooksResponse = {
  books: BookCard[]
}

// ── BẢN THẢO BIÊN TẬP SÁCH (09/12/2026 · TB chỉ thị) — nút "Biên tập" trong
// module Dự án mở trang full-page dựng cuốn sách TỪNG PHẦN. Cấu trúc mục:
// preface | lead:<chapterId> | article:<articleId> | conclusion | references | appendix
// (lưu trong bảng BookSection — bản đè của TB, KHÔNG đụng nội dung bài đăng blog).
// 09/12/2026 · TB chỉ thị "chương hoàn chỉnh": thêm key body:<chapterId> — khi TB/agent
// biên tập xong, nội dung TRỌN CHƯƠNG (ghép từ các bài, đã bỏ ảnh riêng bài, bỏ
// References rời — trích dẫn gộp về References của sách) lưu ở đấy. Chương có body
// hiển thị trong bản thảo thành MỘT mục duy nhất, không còn lead + từng bài rời;
// bài gốc vẫn nằm nguyên trong module Dự án (chất liệu gốc của chương).
export type ManuscriptSectionKind = "front" | "chapter-lead" | "article" | "chapter" | "back"
export type ManuscriptSectionStatus = "empty" | "original" | "edited"

export type ManuscriptSourceRef = {
  citationNo: number
  claimText: string | null
  sourceTitle: string
  venue: string | null
  pubYear: number | null
  doi: string | null
  doiUrl: string | null
  trustScore: number | null
  retracted: boolean
  sourceKind: string
}

// Một mục trong mục lục bản thảo (chưa chứa nội dung — tải riêng khi mở mục)
export type ManuscriptSectionMeta = {
  key: string
  kind: ManuscriptSectionKind
  label: string
  chapterIndex: number | null // 0-based vị trí chương trong sách
  chapterTitle: string | null
  articleIndex: number | null // 0-based vị trí bài trong chương
  wordCount: number
  status: ManuscriptSectionStatus // empty = chưa viết (để trống theo chỉ thị TB) · original = nội dung gốc bài · edited = TB/agent đã biên tập
  langUsed: "vi" | "en" | null // bài gốc đang dùng bản VI hay EN (edited → null)
  hasVi: boolean
  updatedAt: string | null
}

export type ManuscriptStats = {
  chapterCount: number
  articleCount: number
  publishedCount: number
  totalWords: number // tổng từ hiển thị của toàn bộ mục (đã biên tập + bài gốc chưa biên tập)
  estimatedPages: number // quy đổi trang sách @300 từ/trang — trên totalWords
  // FIX CHIA TRANG (TB chỉ thị 10/12 — "cách chia trang hơi không ổn"): tách bạch
  // con số cũ trộn lẫn 2 loại từ khiến "≈ N trang" gây hiểu lầm (đếm cả chất liệu
  // thô gồm refs/appendix rời sẽ bị lược khi biên tập):
  //   · editedWords  — từ các MỤC ĐÃ BIÊN TẬP (body chương, lead, bài override,
  //     preface/conclusion/references/appendix) = bản thảo in thật sự tồn tại
  //   · editedPages  — trang in của riêng editedWords (quy ước 300 từ/trang)
  //   · materialWords — từ BÀI GỐC của chương CHƯA biên tập (chất liệu thô, gồm
  //     refs/appendix rời từng bài — sẽ lược khi gộp thành chương)
  //   · pendingChapters — số chương chưa có body biên tập trọn
  editedWords: number
  editedPages: number
  materialWords: number
  pendingChapters: number
  editedSections: number // số mục đã có bản biên tập
  missingVi: number // sách VI: bài chưa có bản dịch VI · sách EN: luôn = 0 (chuẩn là EN)
  bookLang: "vi" | "en" // ngôn ngữ bản thảo (chỉ thị TB 09/12: sách RAG = EN)
  generatedAt: string
}

export type ManuscriptBookInfo = {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string | null
  domain: string
  coverImage: string | null
  lang: "vi" | "en" // nội dung bài dùng bản EN (en) hay bản VI (vi)
  author: string | null // tác giả — hiện bìa/trang nhan đề/metadata xuất bản
}

export type ManuscriptResponse = {
  book: ManuscriptBookInfo
  stats: ManuscriptStats
  sections: ManuscriptSectionMeta[]
}

// Nội dung đầy đủ của một mục khi TB mở mục đó trong trình biên tập
export type ManuscriptSectionContent = {
  key: string
  contentMd: string
  status: ManuscriptSectionStatus
  wordCount: number
  langUsed: "vi" | "en" | null
  updatedAt: string | null
  chapter: { id: string; title: string; order: number } | null
  article: {
    id: string
    slug: string
    title: string
    displayTitle: string // tiêu đề hiển thị trong sách (theo ngôn ngữ sách: EN gốc hoặc bản dịch VI)
    status: string
    tier: string
    publishedAt: string | null
    createdAt: string
    wordCountOriginal: number | null
    hasVi: boolean
    viEditedByTb: boolean
    sources: ManuscriptSourceRef[]
  } | null
}

export type ManuscriptSaveResponse = {
  ok: true
  key: string
  wordCount: number
  updatedAt: string
}

// WORDS_PER_PAGE — quy ước quy đổi trang sách: 1 trang sách kỹ thuật (~15×23cm)
// chứa ~300 từ. Chỉ là ước lượng để lên kế hoạch, không phải bản dựng in thật.
export const WORDS_PER_PAGE = 300

export type ScheduleItem = {
  id: string
  articleId: string
  articleTitle: string
  articleSlug: string
  lang: string
  projectCode: string | null
  platform: string
  plannedAt: string
  status: string
  canonicalUrl: string | null
  remoteId: string | null
  publishedAt: string | null
  note: string | null
}

export type ScheduleResponse = {
  dryRun: boolean
  liveReady: { medium: boolean; blogger: boolean }
  items: ScheduleItem[]
  counts: { planned: number; published: number; blocked: number }
}

export type RubricCriterionDTO = {
  key: string
  title: string
  weight: number
  desc: string
}

export type SettingsResponse = {
  embed: { provider: string; model: string; dim: number; providers: { key: string; label: string; available: boolean }[] }
  keys: { githubPat: boolean; nim: boolean; openalex: boolean; medium: boolean; google: boolean; googleSecret: boolean; bloggerBlog: boolean }
  dryRun: boolean
  blogger: BloggerStatus
  supabase: { live: boolean; projectRef: string | null; url: string | null }
  rubric: RubricCriterionDTO[]
  rubricTotal: number
  styleGuide: { version: number; contentMd: string; updatedAt: string } | null
  cron: { phase: string; slot: string; timeVN: string; desc: string }[]
  ingestQueries: { id: string; domain: string; source: string; query: string; enabled: boolean; lastRunAt: string | null }[]
  stats: { sources: number; nodes: number; edges: number }
}

// ── Blogger connect wizard (P4 live — BB 23.4) ──
export type BloggerStatus = {
  blogUrl: string
  blogId: string | null
  hasClient: boolean // GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET đã nạp
  clientId: string | null // Client ID đầy đủ đang lưu — điền sẵn form Bước 5 (TB yêu cầu nhìn thấy trực tiếp khi chẩn đoán 403)
  clientSecret: null // AUDIT 08/12 (C-03): luôn null — secret không rời máy chủ
  hasClientSecret: boolean // GOOGLE_CLIENT_SECRET đã lưu trong env — UI hiển thị "đã lưu"
  clientIdMasked: string | null // Client ID đang lưu (che bớt — ID công khai, có sẵn trong URL consent)
  connected: boolean // GOOGLE_REFRESH_TOKEN đã có
  accountEmail: string | null
  dryRun: boolean
  liveReady: boolean // blogId + client + refreshToken + !dryRun
  // BB 24.7 — kiểm định live: token có hoạt động + email tài khoản + quyền với blog đích.
  // null khi chưa consent; server gọi Google (cache 60s) để TB thấy chắc chắn
  // "đã kết nối THẬT bằng tài khoản nào", không chỉ đoán từ env.
  live: {
    ok: boolean // refresh token đổi được access token
    email: string | null // email tài khoản (scope openid email)
    hasEmailScope: boolean
    blogAccess: "ok" | "no-access" | "unknown"
    blogName: string | null
    blogPosts: number | null
    blogsCount: number
    error: string | null
  } | null
}

export type BloggerAuthUrlResponse = {
  url: string
  redirectUri: string
}

export type BloggerBlogInfo = {
  id: string
  url: string
  name: string
  description: string | null
  postsCount: number | null
}

export type BloggerConnectResponse = {
  ok: boolean
  blogId: string | null
  blogUrl: string
  accountEmail: string | null
}

export type JobStepDTO = {
  name: string
  status: string
  startedAt: string | null
  finishedAt: string | null
  error: string | null
}

export type JobDTO = {
  id: string
  jobType: string
  projectCode: string | null
  status: string
  createdAt: string
  finishedAt: string | null
  note: string | null
  steps: JobStepDTO[]
}

export type PipelineResponse = {
  jobs: JobDTO[]
}

export type OverviewActivity = {
  id: string
  agentRole: string
  action: string
  resultSummary: string | null
  createdAt: string
}

export type OverviewResponse = {
  today: string
  gates: { gate1: number; gate2: number; gate3: number }
  pipeline: {
    activeJobs: JobDTO[]
    recentJobs: JobDTO[]
  }
  sources: {
    total: number
    newLast7d: number
    recent: { id: string; title: string; venue: string | null; pubDate: string | null; trustScore: number | null; sourceKind: string; retracted: boolean; doi: string | null }[]
  }
  graph: { nodes: number; edges: number; embedded: number; stubs: number }
  articles: { total: number; byStatus: Record<string, number> }
  metrics: { views7d: number; reads7d: number; engagements7d: number; series: { date: string; views: number }[] }
  llm: { used: number; budget: number; projects: { code: string; used: number; budget: number }[] }
  activity: OverviewActivity[]
  dryRun: boolean
  // BB 25.1 — TB muốn thấy ngay ở góc phải app "đang kết nối bằng tài khoản Google
  // nào": shell poll /api/overview mỗi 60s nên gói trạng thái Blogger vào đây,
  // khỏi gọi riêng /api/blogger/status (live check đã cache 60s phía server).
  google: {
    connected: boolean // GOOGLE_REFRESH_TOKEN đã consent
    accountEmail: string | null // email tài khoản (env sau consent / đọc live từ token)
    liveOk: boolean // refresh token còn đổi được access token
    blogAccess: "ok" | "no-access" | "unknown" // quyền với blog đích
  }
}

// Ô "Nguồn thông tin" & "Nền tảng đăng bài" & "Hạ tầng dữ liệu" trên Bảng điều khiển (/api/platforms)
export type PlatformStatus = "active" | "no-key" | "connected" | "pending" | "not-connected" | "planned"

export type PlatformEntry = {
  id: string
  name: string
  detail: string
  kind?: string
  url?: string
  status: PlatformStatus
  dryRun?: boolean
  metric?: string
}

export type PlatformsResponse = {
  sources: PlatformEntry[]
  publish: PlatformEntry[]
  databases?: PlatformEntry[]
}

export type SearchResponse = {
  results: { label: string; kind: string; score: number; domain: string | null }[]
  provider: string
  model: string
  dim: number
}

// ── NGHIÊN CỨU BỔ SUNG (BB 29 · UI-ENRICH) — agent ENRICHER chạy tại Cổng 2 ──
// TB bấm nút → agent kiểm tra bài (số từ đúng thiết lập? chiều sâu? hấp dẫn? cần
// bổ sung gì? có ảnh chưa?) → nếu cần thì viết lại + sinh ảnh + kiểm chứng lại.

// Kết quả bước AUDIT — hiển thị trong dialog ngay cả khi các bước sau còn chạy
export type EnrichAuditDTO = {
  wordCount: number
  frameMin: number
  frameMax: number
  lengthVerdict: "ok" | "short" | "long"
  imageCount: number
  imageQuota: number
  citationCount: number
  depthScore: number | null
  engagementScore: number | null
  depthIssues: string[]
  engagementIssues: string[]
  missingContent: string[]
  summary: string
  needsRewrite: boolean
  needsIllustration: boolean
  reasons: string[]
}

// Kết quả bước REWRITE — thống kê đổi thay của bài
export type EnrichEditDTO = {
  rewritten: boolean
  aborted: string | null // bài rời Cổng 2 giữa chừng → không sửa gì
  wordBefore: number
  wordAfter: number
  frameMin: number
  frameMax: number
  lengthVerdict: "ok" | "short" | "long"
  newCitations: number
  claimsMapped: number
  /** BB 33 — số trích dẫn cũ bị LOẠI khỏi bài (DOI chết / nguồn rút hồi) —
   *  được thay bằng nguồn bổ sung hoặc bỏ hẳn claim không có nguồn thật */
  droppedCitations?: number
  /** BB 33 — GLM quên khối claims JSON → đối chiếu được dựng lại cơ khí từ
   *  marker [n] trong thân bài (mỗi số hiệu 1 dòng) thay vì bỏ cả lượt */
  claimsSalvaged?: boolean
  sectionsAdded: string[]
  titleChanged: boolean
  viLeak: boolean
  sourcesFetched: number
}

// Báo cáo tổng — output của step "enrich:report"
export type EnrichReportDTO = {
  audit: EnrichAuditDTO
  plan: string[]
  edit: EnrichEditDTO | null
  illustration: { planned: number; embedded: number; dropped: number; skipped?: string } | null
  factcheck: { failed: number; warned: number; clean: boolean } | null
  review: { avg: number; pass: boolean; passCount: number; total: number } | null
  warnings: string[]
  aborted: string | null
}

// 1 bước job trong lượt enrich (GET poll trả về cho dialog)
export type EnrichStepView = {
  name: string
  status: string // pending|running|done|failed|skipped
  error: string | null
  output: Record<string, unknown> | null
}

export type EnrichRunningJob = {
  articleId: string
  title: string
  jobId: string
}

export type EnrichRunningResponse = {
  jobs: EnrichRunningJob[]
}

export type EnrichStartResponse = {
  ok: boolean
  jobId: string
  alreadyRunning: boolean
}

export type EnrichStatusResponse = {
  ok: boolean
  jobId: string
  status: "running" | "done" | "failed"
  articleId: string
  steps: EnrichStepView[]
  report: EnrichReportDTO | null
  error: string | null
}
