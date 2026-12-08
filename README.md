# THE SOURCE — Research, Verified

Ứng dụng pipeline nghiên cứu một người + lực lượng agent: thu thập nguồn học thuật (OpenAlex, kiểm DOI/Crossref) → duyệt 3 cổng (Tổng biên tập) → tổng hợp bộ nhớ → đăng Blogger (dry-run mặc định).

## Stack
- **Next.js 16** (App Router, TypeScript) + Tailwind CSS 4 + shadcn/ui
- **Prisma ORM + Supabase Postgres** (ap-south-1) — toàn bộ state
- **Blogger API** (đăng bài qua OAuth refresh token)
- **OpenAlex / Crossref** — nguồn nghiên cứu, kiểm rút hồi

## Cấu trúc chính
- `src/app/page.tsx` — app shell 6 màn (Bảng điều khiển, Hàng chờ duyệt, Thư viện, Dự án, Lịch đăng, Cài đặt)
- `src/app/api/` — REST API (auth, overview, pipeline, gates, sources, articles, blogger…)
- `src/lib/` — store (Zustand), types, api-client, pipeline logic
- `prisma/schema.prisma` — schema Postgres
- `mini-services/` — dịch vụ phụ (nếu có)
- `scripts/` — seed / export / import dữ liệu

## Chạy locally
```bash
bun install
cp .env.example .env   # điền giá trị thật
bun run db:push        # đồng bộ schema
bun run dev            # http://localhost:3000
```

Đăng nhập: mật khẩu TB (biến `TB_PASSWORD` — không có mật khẩu mặc định; route `/api/auth/login` đơn nhân sự luôn mở, lớp bảo vệ là môi trường mạng triển khai).

## Lưu ý vận hành sandbox
- Nền tảng sandbox đôi khi reset `.env` về mặc định → giữ bản đầy đủ ở `.env.local` (Next.js ưu tiên cao hơn `.env`).
- Bản gốc SQLite nằm ở `db/custom.db` + `db/migration-backup.json` — file CỤC BỘ, không nằm trong repo.
- Không commit `.env` / `.env.local` vào repo (đã nằm trong `.gitignore`).

## Giấy phép
Toàn bộ repo (mã nguồn, tài liệu, bài viết, hình ảnh) thuộc bản quyền © 2026 The Source / vietnq130593-code — **All Rights Reserved**. Cấm sao chép, phân phối, sửa đổi, dùng thương mại và cấm dùng làm dữ liệu huấn luyện AI nếu không có chấp thuận bằng văn bản. Xem `LICENSE`.
