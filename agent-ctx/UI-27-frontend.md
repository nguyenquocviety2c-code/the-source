# Task UI-27 — Frontend: Nút Cài đặt tại Cổng 2 + Đọc song ngữ khi duyệt (THE SOURCE, BB 27)

**Agent**: UI-27-frontend · **Trạng thái**: Hoàn tất — `bun run lint` exit 0 sạch lỗi; `bunx tsc --noEmit` không có lỗi mới nào trong 2 file của task (các lỗi tồn tại sẵn nằm ở `scripts/remove-demo-data.ts`, `src/app/api/blogger/status/route.ts`, `src/app/api/gates/route.ts` — file người khác phụ trách, không đụng tới); dev server compile + serve 200 toàn bộ API test.

## 1. File đã tạo / sửa (chỉ đúng 2 file được phép)
1. **Tạo mới** `src/components/app/article-settings-dialog.tsx` — component `ArticleSettingsDialog` (dialog "Cài đặt bài", sm:max-w-2xl): 4 section ① Khung số từ (grid 2 Input number + hint mặc định tier sinh động từ `LENGTH_SPECS`) · ② Câu hỏi bài viết trả lời · ③ Ý/vấn đề khai thác (2 list edit được qua helper `StringListEditor`: Input + nút ghost X xoá + nút outline sm Plus thêm, container max-h-56 overflow-y-auto, empty state italic) · ④ Ghi chú TB (Textarea min-h-28). Validate client: 300 ≤ n ≤ 8000 (số nguyên, nếu nhập) + min ≤ max → lỗi text-destructive ngay dưới section ①, chặn lưu. Lưu qua `apiPut /api/articles/[id]/settings`; lưu xong toast + đóng dialog + gọi `onSaved(articleId, settings)` cho cha cập nhật state (min/max null → thay bằng mặc định tier để giữ bất biến "card settings luôn chuẩn hoá" như GET /api/gates).
2. **Sửa** `src/components/screens/queue-screen.tsx`:
   - `ArticleCardItem`: thêm nút outline "Cài đặt" (icon `Settings2`) cạnh "Đọc toàn bài" + prop `onOpenSettings`.
   - `QueueScreen`: state `settingsArticle` (pattern giống `readingArticle`) + `applyArticleSettings` (map thay settings đúng thẻ trong `gates.gate2`, KHÔNG refetch /api/gates) + render `ArticleSettingsDialog`.
   - Dialog đọc toàn bài: toolbar nút toggle `Song ngữ EN | VI` (icon `Languages`, `variant={bilingual ? "default" : "outline"}`, aria-pressed) + text-xs muted. Bật → `DialogContent` đổi `className` động `"w-[95vw] sm:max-w-6xl"`, thân thành `grid grid-cols-1 lg:grid-cols-2 gap-4`: pane trái EN (Reader trong ScrollArea max-h-[70vh]) + pane phải VI (done → Reader; loading → spinner "Đang dịch bài cho TB đọc…" + hint 1–2 phút; error → text-destructive + nút "Thử lại"). Tắt → về 1 cột EN như cũ, cache giữ nguyên.
   - State dịch: `bilingual` + `viEntries: Record<articleId, ViEntry>` (loading/done/error) + `viInFlight` (useRef Set — chống gọi trùng khi bật/tắt nhanh). Effect: bật song ngữ hoặc đổi `readingArticle` khi đang bật → gọi `apiPost /api/articles/[id]/translate` 1 lần/bài (cache cục bộ theo articleId; cả lỗi cũng cache, chỉ retry qua nút).
   - KHÔNG đụng: Cổng 1, claims list, review strip, dialog Yêu cầu sửa / Từ chối, logic phán quyết.

## 2. Kết quả kiểm thử (dev server đang chạy, port 3000)
1. `POST /api/auth/login` (password thesource2026) → `{"ok":true}`
2. `GET /api/gates` → gate1: 4, gate2: 1. `gate2[0].settings` = `{savedAt: null, lengthMin: 1600, lengthMax: 2200, questions: [3 câu hỏi charter], angles: [7 heading section], notes: ""}` (bài `9eef3915-46a1-4eb7-8f42-31b9be00d970`, tier quick, lang en, status pending_gate2).
3. `PUT /api/articles/9eef…/settings` body test `{lengthMin:1500, lengthMax:2500, questions:["Q1"], angles:["A1"], notes:"test"}` → `{"ok":true,"settings":{…}}`. **Đã hoàn nguyên sạch**: PUT lại đúng giá trị gốc bước 2, sau đó reset cột `settings` về `null` bằng Prisma one-off (chạy `bun -e` với `DATABASE_URL` lấy từ `.env`) → GET /api/gates xác nhận `savedAt: null, 1600/2200, 3 questions, 7 angles, notes ""` — trùng khớp trạng thái ban đầu. (Lưu ý sandbox: biến môi trường shell có sẵn `DATABASE_URL=file:…` sai — phải truyền thẳng từ `.env`.)
4. `POST /api/articles/9eef3915-…/translate` → `{"ok":true,"cached":false,"title":"HỌC MÁY THỰC SỤ THAY ĐỔI NHỮNG GÌ TRONG PHƯƠNG PHÁP NGHIÊN CỨU KHOA HỌC XÃ HỘI", "contentMd": …}` — dịch mới bằng LLM (62s), contentMd 9.847 ký tự tiếng Việt. 200 ký tự đầu: `# Học máy thực sự thay đổi những gì trong phương pháp nghiên cứu khoa học xã hội\n\nMỗi vài năm lại có một công nghệ xuất hiện trong các khoa học xã hội với bộ dạng của một cuộc cách mạng. Học máy là cá`
5. `bun run lint` → exit 0, không error/warning nào.

## 3. Contract đã tiêu thụ (backend làm sẵn — không đổi)
| Route | Method | Kết quả |
|---|---|---|
| `/api/articles/[id]/settings` | PUT `{lengthMin, lengthMax, questions, angles, notes}` | 200 `{ok:true, settings}` · 400/404/500 `{error}`. min/max nhận null (bỏ trống cả 2 = về mặc định tier); questions/angles trim + tối đa 12 dòng × 500 ký tự; notes ≤ 4.000 ký tự |
| `/api/articles/[id]/translate` | POST `{}` | 200 `{ok, cached, title, contentMd}` (cache vào contentVi/titleVi — pha PUBLISH tái dùng) · 400 nếu bài không phải lang=en / chưa có nội dung |

## 4. Quyết định / lệch so với spec (nhỏ, đều có lý do)
1. **Bỏ trống cả 2 ô số từ = gửi null** (spec chỉ nói "nếu nhập") → backend lưu null → Writer dùng mặc định tier; khi áp vào thẻ trong state gates thì null được thay bằng mặc định tier (giữ type `ArticleCard.settings.lengthMin: number` như types.ts).
2. **Helper "Mặc định theo tier"** sinh động từ `LENGTH_SPECS` (quick 1.600–2.200 · deep 2.400–3.200) thay vì hardcode chữ — đúng con số spec, không lo lệch khi chuẩn đổi.
3. **Cache cả lỗi** theo articleId (spec: "Chỉ gọi 1 lần cho 1 bài") — retry chỉ qua nút "Thử lại" trên pane lỗi.
4. **`viInFlight` useRef Set** (ngoài cache state) — chống double-call khi bật/tắt nhanh (dù `reactStrictMode: false`, giữ an toàn).
5. **State dialog Cài đặt re-init qua `useEffect([article])`** — article prop chỉ đổi identity khi cha set `settingsArticle` (mở bài khác / mở lại), không đổi khi gates refetch nền nên không phá nội dung đang sửa dở.
6. Comment tiêu đề dialog "Yêu cầu sửa" vốn nằm sai chỗ (trên dialog đọc bài) đã dời về đúng vị trí trên dialog tương ứng.

## 5. Ghi chú cho agent chính
- Không sửa bất kỳ file nào ngoài 2 file được phép; không cài package; không viết test; không POST phán quyết vào /api/gates (chỉ GET).
- Dữ liệu sau kiểm thử đã về đúng trạng thái ban đầu (settings = null trong DB). Bản dịch VI của bài test được backend cache vào `contentVi` — đây là cache chính đáng của pipeline (pha PUBLISH tái dùng), không phải dữ liệu bẩn.
