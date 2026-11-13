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

Đăng nhập: mật khẩu TB (biến `TB_PASSWORD`, sandbox mặc định `thesource2026`).

## Lưu ý vận hành sandbox
- Nền tảng sandbox đôi khi reset `.env` về mặc định → giữ bản đầy đủ ở `.env.local` (Next.js ưu tiên cao hơn `.env`).
- Bản gốc SQLite nằm ở `db/custom.db` + `db/migration-backup.json` (dự phòng khi cần).
- Không commit `.env` / `.env.local` vào repo (đã nằm trong `.gitignore`).
