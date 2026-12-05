// scripts/revert-published-to-gate2.ts — GỠ BÀI VỪA ĐĂNG VỀ LẠI CỔNG 2 (TB chỉ thị 30/11/2026)
//
// Hoàn cảnh: đợt triển khai "5 bài cần thiết nhất" (mục F.4) pipeline đã TỰ duyệt
// Cổng 2 + đăng Blogger thật (EN+VI) mà chưa chờ TB đọc. TB chỉ thị: gỡ bài về
// Cổng 2 chờ TB duyệt tay; chỉ đăng lại SAU khi TB bấm Duyệt.
//
// Phạm vi: 6 bài EN + 6 bản VI của đợt 30/11 sáng (5 bài lõi F.4 + bài Evaluation
// Chasm trượt theo cùng lượt chạy):
//   IDEA-79 Reranking Paradox · IDEA-82 Hybrid Search · IDEA-4 Beyond Flat Text
//   IDEA-18 TruthfulRAG · IDEA-98 KG Query Rewriting · IDEA-121 Evaluation Chasm
//
// Từng bài:
//   1) XÓA post Blogger (EN + VI) theo remoteId — Blogger API v3 DELETE = thùng rác
//   2) XÓA PublishSchedule (medium EN, blogger EN, blogger VI)
//   3) XÓA JobStep translate/plan — để pha publish CHẠY LẠI được khi TB duyệt
//      (idempotent key cũ nếu giữ lại sẽ khiến step bị skip (↷) và lịch không tái tạo)
//   4) Article EN + VI → status=pending_gate2, publishedAt=null
//   5) GateDecision gate-2 → pending (bài về lại hàng chờ Cổng 2)
//   6) Ghi AgentRun audit
//
// Khi TB bấm "Duyệt" tại Cổng 2: POST /api/gates → pha publish tự chạy:
// translate (tái dùng bản VI sẵn — không tốn LLM) → plan (lịch mới) → đăng lại.
// Idempotent: chạy script 2 lần không sao (bài không còn 'published' thì bỏ qua).
import { readFileSync } from "fs"
import { randomUUID } from "crypto"

function loadEnvFile(p: string) {
  try {
    const raw = readFileSync(p, "utf-8")
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)\s*$/)
      if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "")
    }
  } catch {
    /* file không tồn tại — bỏ qua */
  }
}
loadEnvFile(".env")
loadEnvFile(".env.local")

const clientId = process.env.GOOGLE_CLIENT_ID
const clientSecret = process.env.GOOGLE_CLIENT_SECRET
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN
const blogId = process.env.BLOGGER_BLOG_ID
if (!clientId || !clientSecret || !refreshToken || !blogId) {
  console.error("Thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN / BLOGGER_BLOG_ID trong env")
  process.exit(1)
}

async function getAccessToken(): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  })
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string }
  if (!res.ok || !json.access_token) {
    throw new Error(`Google refresh HTTP ${res.status}: ${json.error_description || json.error || "không rõ"}`)
  }
  return json.access_token
}

const PROJECT_IDS = [
  "ce0c21fc-a468-4464-b2a1-26b812cf99b5", // IDEA-2026-11-79 — Reranking Paradox
  "9af587cf-fd59-4edd-958d-f071c54c40e1", // IDEA-2026-11-82 — Hybrid Search
  "9a5bdc5f-ea56-4d3c-9524-98fc3e44203d", // IDEA-2026-11-4 — Beyond Flat Text (MegaRAG + subgraph)
  "9e364564-66bd-406b-ba80-6357a9e534ff", // IDEA-2026-11-18 — TruthfulRAG multimodal
  "9419b2ab-c2f3-4c64-93d3-133c5f16166f", // IDEA-2026-11-98 — KG Query Rewriting
  "89d90d63-96cf-40d3-8645-a10a6d97612d", // IDEA-2026-11-121 — Evaluation Chasm
]
const GUARD_AFTER = new Date("2026-11-30T07:00:00Z") // chỉ đụng bài publish trong đợt này

async function trashBloggerPost(at: string, postId: string): Promise<boolean> {
  const res = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts/${postId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${at}` },
  })
  if (res.ok) return true
  console.log(`    ! DELETE ${postId} → HTTP ${res.status} ${(await res.text()).slice(0, 120)}`)
  return false
}

async function main() {
  const at = await getAccessToken()
  console.log("Access token: OK\n")
  const { db } = await import("../src/lib/db")

  const articles = await db.article.findMany({
    where: {
      projectId: { in: PROJECT_IDS },
      parentArticleId: null,
      lang: "en",
      status: "published",
      publishedAt: { gte: GUARD_AFTER },
    },
    orderBy: { publishedAt: "asc" },
  })
  console.log(`Bài EN thuộc phạm vi gỡ: ${articles.length}`)
  if (articles.length === 0) {
    console.log("Không có gì để gỡ (có thể đã gỡ rồi).")
    process.exit(0)
  }

  for (const en of articles) {
    console.log(`\n=== ${en.title}`)
    const vi = await db.article.findFirst({ where: { parentArticleId: en.id, lang: "vi" } })
    const ids = [en.id, ...(vi ? [vi.id] : [])]
    const scheds = await db.publishSchedule.findMany({ where: { articleId: { in: ids } } })

    // 1) Xóa post Blogger (chỉ schedule blogger có remoteId)
    let trashed = 0
    for (const s of scheds) {
      if (s.platform === "blogger" && s.remoteId) {
        if (await trashBloggerPost(at, s.remoteId)) trashed++
      }
    }
    console.log(`  - Blogger: đã chuyển ${trashed} post vào thùng rác (EN${vi ? " + VI" : ""})`)

    // 2) Xóa toàn bộ schedule của cặp bài
    await db.publishSchedule.deleteMany({ where: { id: { in: scheds.map((s) => s.id) } } })
    console.log(`  - Đã xoá ${scheds.length} PublishSchedule (medium EN + blogger EN${vi ? " + blogger VI" : ""})`)

    // 3) Xóa JobStep translate/plan để pha publish tái tạo lịch khi TB duyệt lại
    const delSteps = await db.jobStep.deleteMany({
      where: { idempotentKey: { in: [`publish:${en.id}:translate`, `publish:${en.id}:plan`] } },
    })
    console.log(`  - Đã xoá ${delSteps.count} JobStep (translate/plan) — duyệt lại sẽ chạy fresh`)

    // 4) Trạng thái bài về Cổng 2
    await db.article.update({ where: { id: en.id }, data: { status: "pending_gate2", publishedAt: null } })
    if (vi) await db.article.update({ where: { id: vi.id }, data: { status: "pending_gate2", publishedAt: null } })
    console.log(`  - Article EN${vi ? " + VI" : ""} → pending_gate2, publishedAt=null (giữ gán chương như cũ)`)

    // 5) GateDecision gate-2 → pending (về lại hàng chờ duyệt Cổng 2)
    const gd = await db.gateDecision.findFirst({ where: { gate: 2, entityId: en.id }, orderBy: { createdAt: "desc" } })
    if (gd) {
      await db.gateDecision.update({
        where: { id: gd.id },
        data: {
          decision: "pending",
          decidedAt: null,
          note: "Gỡ về Cổng 2 (30/11 · TB chỉ thị): bài từng bị tự động đăng khi chưa TB duyệt — chờ TB đọc và duyệt tay trước khi đăng lại",
        },
      })
      console.log(`  - GateDecision gate-2 → pending (bài hiện lại trong Hàng chờ duyệt Cổng 2)`)
    }

    // 6) Audit
    await db.agentRun.create({
      data: {
        id: randomUUID(),
        agentRole: "publisher",
        action: "unpublish_revert_to_gate2",
        projectId: en.projectId,
        resultSummary: `Gỡ bài EN${vi ? "+VI" : ""} khỏi Blogger (thùng rác) + về lại Cổng 2 chờ TB duyệt tay — "${en.title.slice(0, 90)}"`,
      },
    })
  }

  // ─── Kiểm chứng ───
  console.log("\n════ KIỂM CHỨNG ════")
  const pend = await db.gateDecision.findMany({ where: { gate: 2, decision: "pending" }, orderBy: { createdAt: "asc" } })
  console.log(`Hàng chờ Cổng 2: ${pend.length} bài`)
  for (const d of pend) {
    const a = await db.article.findUnique({ where: { id: d.entityId }, select: { title: true, status: true } })
    console.log(`  - [${a?.status}] ${a?.title?.slice(0, 90)}`)
  }
  const leftover = await db.publishSchedule.findMany({
    where: { article: { projectId: { in: PROJECT_IDS } } },
  })
  console.log(`Schedule còn sót cho 6 đề tài: ${leftover.length}`)
  const flying = await db.article.findMany({
    where: { status: { in: ["approved", "scheduled"] }, parentArticleId: null },
    select: { title: true, status: true },
  })
  console.log(`Bài EN đang ở trạng thái approved/scheduled (sẽ tự đăng ở pha publish kế): ${flying.length}`)
  for (const f of flying) console.log(`  ! [${f.status}] ${f.title.slice(0, 80)}`)
  const stepLeft = await db.jobStep.count({
    where: { idempotentKey: { in: articles.flatMap((a) => [`publish:${a.id}:translate`, `publish:${a.id}:plan`]) } },
  })
  console.log(`JobStep translate/plan còn sót: ${stepLeft}`)

  process.exit(0)
}

main().catch((e) => {
  console.error("LỖI:", (e as Error).message)
  process.exit(1)
})
