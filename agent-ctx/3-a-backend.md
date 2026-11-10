# Task 3-a — Backend: Blogger OAuth wizard API (THE SOURCE, P4 live — BB 23.4)

**Agent**: 3-a-backend · **Trạng thái**: ✅ Hoàn tất — `bunx tsc --noEmit` exit 0, `bun run lint` 0 error, dev server chạy bình thường (không restart), `.env` không đổi (md5 khớp trước/sau test).

## 1. File đã tạo / sửa
**Tạo mới (8 route, đều `export const dynamic = "force-dynamic"`):**
1. `src/app/api/blogger/status/route.ts` — GET, guardApi
2. `src/app/api/blogger/setup/route.ts` — POST, guardApi
3. `src/app/api/blogger/auth-url/route.ts` — GET, guardApi
4. `src/app/api/blogger/callback/route.ts` — GET, **KHÔNG** guardApi (bảo mật bằng state cookie)
5. `src/app/api/blogger/exchange-code/route.ts` — POST, guardApi
6. `src/app/api/blogger/blogs/route.ts` — GET, guardApi
7. `src/app/api/blogger/connect/route.ts` — POST, guardApi
8. `src/app/api/blogger/disconnect/route.ts` — POST, guardApi

**Sửa (1 file):** `src/app/api/settings/route.ts` — GET thêm `blogger` + `supabase` + `keys.googleSecret` + `keys.bloggerBlog`; PUT thêm `publishDryRun?: boolean`. Logic rubric/styleGuide cũ giữ nguyên, chỉ thêm import `upsertEnvVar` + helper oauth. **types.ts KHÔNG sửa** (type đã có sẵn, settings route giờ mới compile đủ type).

## 2. Kết quả kiểm chứng
- `bunx tsc --noEmit` → **exit 0** (toàn dự án, gồm cả file agent song song).
- `bun run lint` → 0 error (1 warning sẵn có ở `scripts/import-data.ts`, không phải file của task).
- Smoke test bằng curl trên dev server đang chạy (không restart, không build):
  - `GET /api/blogger/status` → 200 đúng shape; không session → **401** ✓
  - `GET /api/blogger/auth-url?mode=desktop` → **400** `"Chưa có GOOGLE_CLIENT_ID — nhập Client ID ở bước 5 trước"` (đúng — hiện .env chỉ có placeholder rỗng) ✓
  - `GET /api/blogger/callback?state=bogus` (không cookie, không đăng nhập) → **303** `/?blogger=error&reason=state_mismatch` ✓
  - `GET /api/blogger/callback?error=access_denied&error_description=Người dùng từ chối` → 303 `/?blogger=error&reason=<encoded>` ✓
  - `GET /api/blogger/callback?state=<khớp cookie>&code=garbage` → 303 reason thiếu env + **set-cookie xoá ts_oauth_state (Max-Age=0)** ✓
  - `POST /api/blogger/exchange-code` `{}` → 400 `"Không tìm thấy mã code trong input"`; có URL chứa code → 400 `"Chưa có GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET — nhập ở bước 5"` ✓
  - `GET /api/blogger/blogs` → **502** `"Không liệt kê được blog: GOOGLE_... chưa cấu hình (BB 23.4)"` ✓
  - `POST /api/blogger/connect` `{}` → 400 `"Thiếu blogId"`; `{blogId:"123"}` → 502 (refreshAccessToken fail) ✓
  - `POST /api/blogger/setup` sai format → 400 `"Client ID không đúng định dạng *.apps.googleusercontent.com"`; đúng format thiếu secret → 400 `"Client Secret không được để trống"` ✓
  - `GET /api/settings` → đủ `blogger`, `supabase` (live=true), `keys.googleSecret/bloggerBlog` ✓
  - `PUT /api/settings {"publishDryRun":true}` → `{"ok":true,"results":["PUBLISH_DRY_RUN=1"]}` — ghi "1" trùng giá trị hiện tại → **.env md5 không đổi** ✓
- **Không test** disconnect (sẽ xoá dòng GOOGLE_REFRESH_TOKEN placeholder khỏi .env) và các nhánh cần Google token thật (auth-url build URL, exchange thật, blogs/connect thành công) — .env hiện chỉ chứa placeholder rỗng; TB chạy wizard thật sẽ phủ các nhánh đó. Các module dùng lại (`buildAuthUrl`, `exchangeCode`, `listBlogs`, `upsertEnvVar`) đã được viết + test ở pha trước.
- **Không ghi secrets ra log** — mọi lệnh test không in giá trị env.

## 3. Contract cuối (cho agent chính + agent UI tích hợp)
Mọi route đều đọc env MỖI REQUEST (upsertEnvVar set process.env ngay → không cần restart).

| Route | Method / Body-Query | Response |
|---|---|---|
| `/api/blogger/status` | GET (auth) | 200 `BloggerStatus` = `{ blogUrl, blogId, hasClient, connected, accountEmail: null, dryRun, liveReady }` · 401 |
| `/api/blogger/setup` | POST (auth) `{ clientId, clientSecret }` | 200 `{ ok: true, hasClient: true }` · 400 `{ error }` (sai format ID / thiếu secret) · 500. Ghi `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` |
| `/api/blogger/auth-url` | GET (auth) `?mode=web\|desktop&origin=<encodeURIComponent(window.location.origin)>` | 200 `BloggerAuthUrlResponse` = `{ url, redirectUri }` · 400 nếu thiếu client id. mode=web → `redirectUri = {origin}/api/blogger/callback`; desktop → `http://localhost:3000/api/blogger/callback`. **Side effect:** set cookie `ts_oauth_state` (httpOnly, lax, 600s) |
| `/api/blogger/callback` | GET **không auth** (Google gọi) `?code&state` \| `?error&error_description` | **303 redirect**: `/?blogger=ok&email=<email>` (nếu lấy được email) \| `/?blogger=error&reason=<mã hoá>`. Lý do: `state_mismatch`, `missing_code`, lỗi Google, hoặc `"Thiếu GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET"`. State khớp → xoá cookie. Có `refreshToken` → ghi `GOOGLE_REFRESH_TOKEN` |
| `/api/blogger/exchange-code` | POST (auth) `{ input?: string; redirectUri?: string }` — input là URL có `code=` hoặc code trần | 200 `BloggerConnectResponse` = `{ ok: true, blogId, blogUrl, accountEmail }` · 400 `{ error }`. redirectUri default = URI desktop |
| `/api/blogger/blogs` | GET (auth) | 200 `{ blogs: BloggerBlogInfo[] }` · 502 `{ error: "Không liệt kê được blog: ..." }` |
| `/api/blogger/connect` | POST (auth) `{ blogId }` — phải nằm trong listBlogs của token | 200 `BloggerConnectResponse` **+ field thêm `blogName: string`** · 400 (thiếu/không thuộc tài khoản) · 502. Ghi `BLOGGER_BLOG_ID` **+ `BLOGGER_BLOG_URL`** |
| `/api/blogger/disconnect` | POST (auth) | 200 `{ ok: true }` · 500. Xoá `GOOGLE_REFRESH_TOKEN` (giữ BLOGGER_BLOG_ID) |
| `/api/settings` | GET (auth) | Thêm vào payload: `blogger: BloggerStatus`, `supabase: { live, projectRef, url }`, `keys.googleSecret: boolean`, `keys.bloggerBlog: boolean` |
| `/api/settings` | PUT (auth) | Body thêm `publishDryRun?: boolean` → upsert `PUBLISH_DRY_RUN` ("1"=dry-run, "0"=live), `results` thêm `"PUBLISH_DRY_RUN=1|0"` |

**Luồng wizard khuyến nghị cho UI (BB 23.4):**
- Web: `GET auth-url?mode=web&origin=...` → mở `url` → Google → callback → về `/?blogger=ok&email=...` (page.tsx đọc query, làm mới status).
- Desktop: `GET auth-url?mode=desktop` → mở `url` → TB copy URL redirect → `POST exchange-code { input: <URL> }`.
- Sau khi connected: `GET /api/blogger/blogs` → `POST /api/blogger/connect { blogId }` → `PUT /api/settings { publishDryRun: false }` → `liveReady=true`.

## 4. Quyết định / lệch so với spec (đều ghi comment trong code)
1. **Callback redirect:** dùng `new NextResponse(null, { status: 303, headers: { Location } })` thay vì `Response.redirect()` — cùng ngữ nghĩa (origin tuyệt đối), nhưng set được `set-cookie` xoá state **ngay trên response** (đã test Node + Bun: `res.cookies.set` hoạt động) → không phụ thuộc Next áp mutableCookies cho response redirect. Đã verify bằng curl: header set-cookie Max-Age=0 có mặt.
2. **Callback thêm 2 nhánh phòng thủ** (ngoài spec): thiếu `code` → `reason=missing_code`; thiếu client id/secret → redirect reason rõ ràng thay vì throw exchange với giá trị undefined.
3. **Connect lưu thêm `BLOGGER_BLOG_URL`** (ngoài `BLOGGER_BLOG_ID`) — vì `bloggerBlogUrl()` có sẵn đọc env này; không lưu thì status/blogUrl sẽ hiện mặc định thesource-x kể cả khi TB chọn blog khác. Trả thêm `blogName` (ngoài type `BloggerConnectResponse`) cho UI hiển thị tên blog — field tuỳ chọn, type gốc vẫn đủ khớp.
4. **Disconnect giữ `BLOGGER_BLOG_ID`** — chỉ ngắt token (spec chỉ yêu cầu xoá refresh token); TB đổi blog thì connect lại.
5. **Setup trim** input trước validate (dán từ Google Console dễ thừa space).
6. **Result string PUT settings**: `"PUBLISH_DRY_RUN=1|0"` = đúng giá trị đã ghi vào env (không đảo nghĩa).
7. **Callback đọc state từ `req.cookies`** (thay `cookies()` jar) — đồng nhất; cookie chỉ set qua auth-url.

## 5. Trạng thái env thực tế (để agent chính biết)
- `.env` đang có **placeholder rỗng** `GOOGLE_CLIENT_ID=`, `GOOGLE_CLIENT_SECRET=`, `GOOGLE_REFRESH_TOKEN=` → runtime hiện `hasClient=false, connected=false`. TB phải chạy wizard thật (bước 5 → connect) thì `connected=true`.
- `BLOGGER_BLOG_ID=5762685659965201207` đã có (khớp blog thesource-x), `PUBLISH_DRY_RUN=1` → hiện `liveReady=false` cho tới khi TB tắt dry-run.
- `accountEmail` luôn `null` từ API status/settings — UI giữ email từ response connect/exchange-code hoặc query `?blogger=ok&email=` (đã theo đúng spec).
