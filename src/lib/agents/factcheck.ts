// FACT-CHECKER (BB 5 pipeline) — cơ KHÍ, không dùng LLM:
//  mỗi trích dẫn: DOI sống? (Handle API) · bị rút hồi? (Crossref update-to) · claim ↔ nguồn khớp? (cosine embed)
import { db } from "../db"
import { embedOne, cosine } from "../embed"
import { checkDoiAlive, checkRetracted } from "../research/doi"

export type ClaimCheck = {
  citationNo: number
  doi: string | null
  sourceTitle: string
  doiAlive: "ok" | "dead" | "unknown"
  retracted: boolean
  support: number // cosine claim ↔ title+abstract
  status: "pass" | "warn" | "fail"
  note?: string
}

export type FactCheckResult = {
  checks: ClaimCheck[]
  failed: number
  warned: number
  clean: boolean
  /** FIX rà soát: bài 0 trích dẫn = vi phạm quy tắc trích dẫn tuyệt đối — không cho qua */
  noCitations?: boolean
}

// K3 (04/12 — đánh giá kiến trúc) — tóm tắt kiểm định cơ khí lưu vào
// article.settings.factcheck để hiển thị tại Cổng 2: TB thấy con số end-cuối
// 0-LLM (DOI sống + rút hồi + cosine claim↔nguồn) ngay trên thẻ bài, không phải
// mò vào JobStep. Ghi MERGE — giữ nguyên cài đặt TB đã lưu trong settings.
export type FactcheckSummary = {
  at: string
  claims: number
  pass: number
  warn: number
  fail: number
  avgSupport: number | null
}

async function persistFactcheckSummary(articleId: string, checks: ClaimCheck[], failed: number, warned: number): Promise<void> {
  try {
    const art = await db.article.findUnique({ where: { id: articleId }, select: { settings: true } })
    const prev = (art?.settings as Record<string, unknown> | null) ?? null
    const withSupport = checks.filter((c) => c.support > 0)
    const summary: FactcheckSummary = {
      at: new Date().toISOString(),
      claims: checks.length,
      pass: checks.filter((c) => c.status === "pass").length,
      warn: warned,
      fail: failed,
      avgSupport: withSupport.length
        ? Math.round((withSupport.reduce((s, c) => s + c.support, 0) / withSupport.length) * 100) / 100
        : null,
    }
    await db.article.update({
      where: { id: articleId },
      data: { settings: { ...prev, factcheck: summary } },
    })
  } catch {
    /* lưu tóm tắt thất bại không được làm hỏng factcheck chính */
  }
}

export async function factCheckArticle(articleId: string): Promise<FactCheckResult> {
  const links = await db.articleSource.findMany({
    where: { articleId },
    include: { source: true },
    orderBy: { citationNo: "asc" },
  })
  // FIX rà soát 11/2026: 0 trích dẫn trước đây được tính là clean (failed=0) → bài trống
  // trích dẫn lọt qua tới hội đồng chấm. Chuẩn "mọi claim có [n]" — bài không
  // có trích dẫn nào là lỗi trầm trọng, trả failed để pipeline chuyển revision.
  if (links.length === 0) {
    return { checks: [], failed: 1, warned: 0, clean: false, noCitations: true }
  }
  const checks: ClaimCheck[] = []
  for (const link of links) {
    const src = link.source
    let doiAlive: ClaimCheck["doiAlive"] = "unknown"
    let retracted = src.retracted
    if (src.doi) {
      const alive = await checkDoiAlive(src.doi)
      doiAlive = alive.status === "ok" ? "ok" : alive.status === "dead" ? "dead" : "unknown"
      if (alive.status === "ok") {
        const retr = await checkRetracted(src.doi)
        // FIX rà soát 11/2026: Crossref không phản hồi (source="unavailable") →
        // GIỮ nguyên cờ retracted cũ + không đè retractionCheckedAt (để lượt recheck
        // sớm thử lại) — trước đây mạng lỗi xoá trắng cờ rút hồi đã biết.
        if (retr.source === "unavailable") {
          retracted = src.retracted
        } else {
          retracted = retr.retracted
          if (retracted !== src.retracted) {
            await db.source.update({ where: { id: src.id }, data: { retracted, retractionCheckedAt: new Date() } })
          } else {
            await db.source.update({ where: { id: src.id }, data: { retractionCheckedAt: new Date() } })
          }
        }
      }
    }
    // support cosine claim ↔ nguồn (BB 22.1: 0.49–0.71 là vùng hợp lệ)
    let support = 0
    if (link.claimText) {
      const cv = await embedOne(link.claimText, "query")
      const sv = await embedOne(`${src.title} — ${src.venue || ""}\n${(src.abstract || "").slice(0, 500)}`, "passage")
      support = Math.round(cosine(cv, sv) * 100) / 100
    }
    let status: ClaimCheck["status"] = "pass"
    let note: string | undefined
    if (retracted) {
      status = "fail"
      note = "nguồn bị rút hồi — điểm liệt"
    } else if (doiAlive === "dead") {
      status = "fail"
      note = "DOI chết"
    } else if (doiAlive === "unknown" && src.doi) {
      status = "warn"
      note = "DOI không kiểm được (mạng) — cần kiểm lại"
    } else if (link.claimText && support < 0.15) {
      status = "warn"
      note = `đối chiếu yếu (cosine ${support})`
    }
    checks.push({
      citationNo: link.citationNo,
      doi: src.doi,
      sourceTitle: src.title,
      doiAlive,
      retracted,
      support,
      status,
      note,
    })
  }
  const failed = checks.filter((c) => c.status === "fail").length
  const warned = checks.filter((c) => c.status === "warn").length
  await persistFactcheckSummary(articleId, checks, failed, warned)
  return { checks, failed, warned, clean: failed === 0 && warned === 0 }
}
