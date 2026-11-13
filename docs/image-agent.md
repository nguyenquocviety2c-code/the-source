# ILLUSTRATOR — Thiết kế agent hình ảnh cho bài viết (UI-ILL · BB 28)

Ngày chốt: 13/11/2026 · Trạng thái: đã triển khai trong pipeline

## 1. Quyết định: 1 AGENT (không phải team)

**Kết luận: một agent duy nhất — ILLUSTRATOR — với quy trình 4 bước bên trong.**

Lý do không cần team (Art Director + Illustrator + QA Checker):

1. **Các bước dùng năng lực mô hình KHÁC NHAU, không phải nhân cách khác nhau.**
   Plan = LLM văn bản · Render = mô hình sinh ảnh · QA = VLM xem ảnh.
   Tách thành 3 agent chỉ thêm chi phí phối hợp (LLM gọi LLM để bàn giao) mà
   không thêm chất lượng — cùng một đầu bài, một phong cách cố định.
2. **Kỷ luật ngân sách:** trần LLM charter là 40 lệnh gọi/đề tài. Team nhân số
   call (mỗi "cuộc họp" giữa các agent là lệnh gọi). 1 agent tốn ~3 (quick) đến
   ~7 (deep) lệnh gọi/bài, tính thẳng vào trần như mọi agent khác.
3. **Không có tác vụ song song cần phân vai:** 3 ảnh/bài là tối đa, chạy tuần tự
   trong cùng một step idempotent — không sinh lợi từ việc tách người.
4. **Nhất quán kiến trúc:** toàn bộ 9 agent hiện có (Writer, 3 Reviewers,
   Researcher, Scout, Fact-checker cơ khí, Translator, Consolidator) đều theo
   mẫu "1 vai = 1 persona prompt + năng lực SDK", được step machine điều phối.

Khi nào mới cân nhắc nâng thành team: nếu Phase 2 cần **nghiên cứu phong cách
thương hiệu** (brand study nhiều lượt, A/B nhiều concept, khảo sát ảnh deployed
đọc được trên Blogspot) — khi đó tách ART DIRECTOR làm concept system riêng.

## 2. Cách agent triển khai (câu trả lời "assistant đóng vai / subagent / lai")

**Mẫu hiện có của The Source = "agent đóng vai qua SDK ở BACKEND" + điều phối
trong code — bản chất là mô hình lai (hybrid):**

| Thành tố | Cách thực hiện | Ví dụ |
|---|---|---|
| Trí tuệ | `z-ai-web-dev-sdk` chạy **bắt buộc ở backend** (llm.ts: `brain()`) | GLM chat, image API, VLM |
| Nhân cách | System prompt định vai trong tiếng Việt, theo chuẩn BB | "Bạn là ILLUSTRATOR của The Source…" |
| Cơ thể/công cụ | Code TypeScript thường (HTTP, fs, DB) — không phải tool-call tự do | DOI check, ghi file, Prisma |
| Trí nhớ | `agent_runs` (episodic — mọi hành động ghi vết) + `graph_nodes` (semantic, gom đêm) | logAgentRun |
| Điều phối | Step machine idempotent (machine.ts) — mỗi việc 1 key, lượt cron sau tiếp nối | `research:gate2_package` |
| Kiểm soát | Trần LLM/charter (chargeLlm), 3 cổng TB, dry-run publish | BudgetExceededError |
| Con người | TB duyệt 2 cổng, cài đặt riêng từng bài/đề tài (BB 27) | dialogs UI-27/28 |

KHÔNG dùng subagent tự trị (mỗi agent tự quyết chuỗi hành động, gọi nhau) vì
pipeline xuất bản cần **khả lặp + khả tra**: 1 bài chạy lại 3 lần phải ra đúng
1 kết quả; mọi bước phải dừng được ở cổng của TB. Vai + step machine cho đúng
điều đó; subagent tự trị thì không.

## 3. Quy trình 4 bước của ILLUSTRATOR (trong 1 agent)

```
gate2_package (bài đạt ≥ 8/10 review)
└─ illustrateArticle(articleId)  [best-effort — không bao giờ chặn bài]
   1. PLAN   (LLM, json)   — đọc tiêu đề + tóm tắt + heading
                            → concept + alt text EN cho từng slot
   2. RENDER (image API)  — concept + STYLE CỐ ĐỊNH do code ép:
                            editorial trừu tượng, KHÔNG chữ/số/biểu đồ giả,
                            bảng màu teal-mực-kem, cover 1440x720, section 1344x768
   3. QA     (VLM)         — kiểm text rác / biến dạng / "giả biểu đồ"
                            → fail: regenerate 1 lần (thêm chỉ thị cấm chữ)
                            → vẫn fail: XÓA ảnh, bài vẫn lên cổng
   4. EMBED               — chèn vào contentMd:
                            cover ngay sau dòng tiêu đề,
                            section ngay dưới heading tương ứng,
                            kèm caption công bố AI mỗi ảnh
```

## 4. Số lượng · vị trí · thiết kế · chất kiểm (chuẩn TB duyệt)

| Tier | Số ảnh | Vị trí |
|---|---|---|
| quick | 1 | Cover — ngay sau tiêu đề bài |
| deep | 3 | Cover + 2 minh hoạ section (2 heading do PLAN chọn, cắm ngay dưới heading) |

- **Không** chèn ảnh vào References / AI disclosure / Research Appendix.
- **Toàn vẹn nghiệp vụ:** chỉ minh hoạ ẩn dụ trừu tượng — CẤM sinh biểu đồ,
  số liệu, hình vẽ giống kết quả nghiên cứu (nguy cơ bị hiểu là dữ liệu thật).
- **Phong cách cố định bằng code** (STYLE_SUFFIX trong illustrator.ts) — LLM
  chỉ chọn concept, không thể đổi phong cách thương hiệu.
- **QA fail 2 lần → bỏ ảnh** — ưu tiên "bài không có ảnh" hơn "bài có ảnh xấu".
- **Caption công bố AI mỗi ảnh** (EN: `*Illustration: AI-generated for The
  Source*` · bản dịch VI: `*Minh hoạ: AI tạo cho The Source*`) — đúng chuẩn
  disclosure AI của The Source.
- **Idempotent:** bài đã chứa `/images/articles/<slug>/` → bỏ qua; ảnh lưu tại
  `public/images/articles/<slug>/{cover,s1,s2}.png`.

## 5. Luồng ảnh qua các nền tảng

```
contentMd (EN) ──┬─ Reader dialog Cổng 2 → TB duyệt TRỌN GÓI văn + ảnh
                 ├─ Medium (markdown)   → absolutize ](/images/… → ](https://origin/images/…
                 └─ Blogger VI          → TRANSLATOR giữ nguyên dòng ảnh
                                          + safety-net reembedImagesForVi chèn lại ảnh bị rơi
                                          → mdToHtml → absolutize src="…" → insertBloggerPost
```

- Trong app + dry-run: URL tương đối `/images/articles/…` (file outbox mở được).
- Đăng thật: `PUBLIC_APP_ORIGIN` (env) → URL tuyệt đối cho Medium/Blogger.
- Bản dịch VI: TRANSLATOR được yêu cầu giữ nguyên dòng ảnh; nếu LLM làm rơi,
  `reembedImagesForVi()` chèn lại chính xác theo vị trí tỷ lệ — không tin
  tưởng tuyệt đối output LLM.

## 6. Chi phí & ngân sách

| Bước | Lệnh gọi mô hình/bài |
|---|---|
| quick (1 ảnh) | 1 plan + 1 render + 1 QA ≈ 3 |
| deep (3 ảnh) | 1 plan + 3 render + 3 QA ≈ 7 |
| QA fail → retry | +2/ảnh (render lại + QA lại, tối đa 1 lần/ảnh) |

Tất cả tính vào `llmUsed` của charter (chargeLlm) — vượt trần = dừng, bài lên
cổng không kèm ảnh (best-effort).

## 7. File liên quan

- `src/lib/agents/illustrator.ts` — agent (plan → render → QA → embed) + re-embed VI
- `src/lib/pipeline/phases.ts` — gọi ở `gate2_package` + `phaseReview` (best-effort)
- `src/lib/agents/writer.ts` — TRANSLATOR giữ ảnh + safety-net VI
- `src/lib/publish/adapters.ts` — absolutize URL ảnh khi đăng Medium/Blogger
- `src/components/app/reader.tsx` + `globals.css` — hiển thị ảnh + caption trong reader
- `scripts/audit-en-purity.ts` — audit thuần EN toàn kho (kèm đếm ảnh đã nhúng)
