# Task 9-a — Frontend: DashboardScreen + QueueScreen (THE SOURCE)

**Agent**: task9a-frontend · **Ngày**: 2026-11-10 · **Trạng thái**: ✅ Hoàn tất, `bunx tsc --noEmit` exit 0

## File đã viết (chỉ 2 file được phép, không đụng file khác)
1. `src/components/screens/dashboard-screen.tsx` — Màn "Bảng điều khiển" (Hôm nay, BB 9.2)
2. `src/components/screens/queue-screen.tsx` — Màn "Hàng chờ duyệt ⭐" (3 cổng TB)

## Cấu trúc DashboardScreen
- **StatCard** × 6 (grid 2/3/6 cột, click → setTab): Chờ Cổng 1/2/3 (queue), Nguồn + "+N 7 ngày" (library), Bài viết + byStatus nổi (queue), Lượt xem 7 ngày + reads/engagements (schedule). `role="button"`, keyboard Enter/Space, `tabular-nums`.
- **Việc cần làm hôm nay**: sinh từ dữ liệu (gate1/gate2/activeJobs), nút "Đi tới"; empty state "pipeline 6 mốc cron tự chạy theo lịch giờ VN".
- **Pipeline card**: "Đang chạy" (activeJobs, empty state nhỏ) + "Lượt chạy gần nhất" (recentJobs trong ScrollArea max-h-64; mỗi job: phase icon + StatusBadge + projectCode + relTime + steps chip nhỏ check/x theo status, tên step rút gọn sau dấu ":").
- **Chạy pha ngay**: 6 nút INGEST/SCOUT/RESEARCH/REVIEW/PUBLISH/CONSOLIDATE (icon đúng spec), disable khi 1 pha đang chạy, LoaderCircle + "đang chạy..." khi busy; gọi `apiPost("/api/pipeline", {phase viết thường})` → toast "Pha X xong" + mô tả summary rút gọn (`fmtPhaseSummary` — map field VN: newSources/proposed/processed/published/recheck/memory/stats...) → `refreshOverview()`. Tooltip cron 8 lượt giờ VN.
- **Nguồn mới nổi** (ScrollArea max-h-72): trust badge + sourceKind chip + title line-clamp-1 + venue·năm + DOI link ExternalLink (`https://doi.org/{doi}`); "RÚT HỒI" destructive nếu retracted.
- **Lượt xem 14 ngày**: recharts LineChart h-140, stroke đọc `--chart-1` qua getComputedStyle (kèm re-read theo resolvedTheme), grid mảnh, tooltip VN, tick dd/MM. Cạnh phải: **Hoạt động agent** (10 agentRun, icon theo agentRole map spec: scout=Compass, writer=PenLine, r1/r2/r3=Scale, translator=Languages, publisher=Send, consolidator=MoonStar, researcher=Search, fact_checker=ShieldCheck).
- Skeleton khi `!overview` (DashboardSkeleton, aria-busy).

## Cấu trúc QueueScreen
- Tabs full-width mobile (tab 2 dòng: tên cổng + badge số/“Phase 2” + chú thích), fetch `/api/gates` khi mount + khi đổi tab nội bộ (giữ data cũ, có dòng "Đang làm mới" inline; skeleton chỉ khi !gates; lỗi → Alert + nút thử lại).
- **Cổng 1 — CharterCardItem**: header code Badge primary + StatusBadge + relTime, title, DomainBadge + TierBadge(productType), charterNote italic bg-accent/50; **6 trường** grid md:2 cột: ① câu hỏi + chip "mô tả/nhân quả/dự báo" outline muted, ② scopeIn ✓ chart-2 / scopeOut ✗ chart-4, ③ keyword chips, ④ seedSources (title + doi.org link + why), ⑤ milestones checklist CheckCircle2/Circle + target, ⑥ Progress llmUsed/llmBudget + "N lệnh gọi / trần M — chống vòng lặp (C2)".
- **Cổng 2 — ArticleCardItem**: title + ScoreBadge avgScore text-base phải + Tier/Lang/Status/projectCode/Domain/"N từ"; dòng "Viết bởi agent" + tooltip "Người chấm ≠ người viết (BB 3.13)"; summary line-clamp-2; **3 ReviewerCard** (md:3 cột): tên R1/R2/R3 theo spec + ScoreBadge + verdict icon + 7 hàng rubric (tên ngắn + Progress h-1.5 màu chart-2 khi đủ / chart-4 khi trừ + "score/weight") + fatal → Alert destructive "ĐIỂM LIỆT" + notes max-h-24 thin-scroll; **ClaimsTable** (ScrollArea max-h-96, header sticky): [n] Badge, claimText, sourceTitle, venue·năm, trust, nút "doi.org" target _blank (nếu doiUrl), retracted → Badge "RÚT HỒI — điểm liệt" + row tint; **PreviewBlock** Collapsible "Xem trước nội dung" (bg-paper, whitespace-pre-wrap, max-h-96 thin-scroll) + "Toàn bài trong Thư viện sau khi duyệt".
- **GateActions** (dùng chung): Duyệt (primary + Check) / Yêu cầu sửa (outline + SquarePen → Dialog Textarea bắt buộc, validate rỗng) / Từ chối (outline destructive + X → AlertDialog + ghi chú tuỳ chọn). `POST /api/gates {gate, entityId, decision, note?}` → toast "Đã ghi phán quyết" + effects join "; " → xoá thẻ local + loadGates + refreshOverview. Loading spinner trên đúng nút đang chạy; **disable cả 3 nút khi 1 đang chạy** (toàn màn). Gate 2 note: "Duyệt bài → pha PUBLISH tự chạy nền…". Empty state từng cổng + Cổng 3 (BookOpen, "Phase 2", hiển thị gate3Note từ API).

## Kết quả kiểm chứng (thực chạy, không mutate dữ liệu)
- `bunx tsc --noEmit` → exit 0 (2 lần, sau khi dọn 2 import thừa).
- Browser smoke test (agent-browser, session riêng): login thật, dashboard render đủ 6 stat + todo + pipeline + 6 pha + nguồn + LineChart (svg h-140, stroke = giá trị computed chart-1 lab(...), tick dd/MM đúng, trục Y 0/45/90/135/180 đúng thứ tự — xác nhận bằng eval DOM, VLM-screenshot báo overlap/trục sai là ảo). Queue: 2 charter card đủ 6 trường + progressbar "0/40", article card đủ 3 reviewer (7 tiêu chí/mỗi reviewer, đúng 3/3, 1/2...), bảng 6 claim→DOI, Collapsible preview mở/đóng, Dialog "Yêu cầu sửa" (nút gửi disabled → enabled khi nhập note, Huỷ hoạt động), AlertDialog "Từ chối" (Huỷ hoạt động — không submit để tránh mutate seed), Cổng 3 empty state. Không lỗi console/page errors.
- Mobile 390px: không tràn ngang ở dashboard + queue (scrollWidth == 390), tab cao 54px.

## Vấn đề contract API phát hiện (KHÔNG tự sửa types.ts)
1. `ReviewCard.scores` là `Record<string, unknown> & { fatal?: string[] }` — UI phải coerce `unknown` → number (đã làm qua helper `asNumber`, an toàn). OK.
2. `OverviewResponse.metrics.series` thực tế chỉ có **12 điểm** dù spec UI gọi "Lượt xem 14 ngày" — giữ nhãn theo spec, dữ liệu vẽ столько điểm có sẵn.
3. `CharterCard.gate` trả field `decision` ("pending") — khớp STATUS_LABELS; không có field riêng "chờ TB" ngoài đó.
4. `ClaimCard` gate2 có sẵn `doiUrl`; còn `OverviewResponse.sources.recent[].doi` **chỉ là chuỗi DOI** (không có url) → UI tự dựng `https://doi.org/{doi}`.
5. `CharterCard.seedSources[].doi` cũng chỉ là chuỗi DOI → tự dựng link tương tự.
6. POST `/api/pipeline` trả `{jobId, phase, summary}` với summary thay đổi theo pha (ingest: newSources/newNodes/newEdges/queryResults/totalFetched/revivedSteps; scout: proposed/inserted; research: processed; review: reviewed; publish: published; consolidate: recheck/memory/stats) → UI viết bộ rút gọn generic `fmtPhaseSummary` thay vì từng pha.
7. lucide-react **0.525 không có icon `MessageSquarePen`** (chỉ có ở bản mới hơn) → dùng `SquarePen` thay thế cho nút "Yêu cầu sửa" (tsc phát hiện).

## Ghi chú cho agent sau
- Shell (page.tsx) có quirk đăng nhập: `refreshOverview().then(setAuthed(true))` chạy cả khi 401 (refreshOverview không re-throw) → LoginOverlay có thể chỉ hiện sau poll 60s. Không sửa (không thuộc quyền).
- Dev server từng restart giữa chừng (supervisor tự kéo lại); dev.log bị truncate theo `tee`. Không ảnh hưởng code.
- Ghi record này vào `/home/z/my-project/agent-ctx/` vì `/agent-ctx` ở root không cho phép tạo (permission denied, không có sudo).
