// VÁ CƠ HỌC 2 BÀI MỚI (03/12) — theo khuôn scripts/tmp/fix-*.ts (idempotent, assert an toàn):
//   1) IDEA-2026-11-138 StructRAG — Writer bị rò khối ```json claims (output cấu trúc)
//      vào cuối contentMd; bản VI dịch nhầm khối đó luôn → cắt cả hai. wordCount tính lại.
//   2) IDEA-2026-11-133 DRAGIN — bản VI có heading "## Datasets and Metrics" chưa dịch
//      (quy tắc Translator: đổi nhãn chuẩn) → "## Tập dữ liệu và Đo lường".
// Chạy: (unset DATABASE_URL; bun scripts/tmp/fix-new3-mechanical.ts)
import { db } from "../../src/lib/db"
import { countWords } from "../../src/lib/agents/writer"

async function main() {
  // ── 1) 138 StructRAG ──
  const p138 = await db.project.findUnique({ where: { code: "IDEA-2026-11-138" }, select: { id: true } })
  const a138 = await db.article.findFirst({
    where: { projectId: p138!.id, parentArticleId: null, status: "pending_gate2" },
    select: { id: true, contentMd: true, contentVi: true, wordCount: true },
  })
  if (!a138) throw new Error("138: không tìm thấy bài pending_gate2")
  let en = a138.contentMd ?? ""
  let vi = a138.contentVi ?? ""

  const fenceIdx = en.lastIndexOf("```json")
  if (fenceIdx >= 0) {
    // sanity: fence phải nằm ở 15% cuối bài và trước nó là bullet hợp lệ của phụ lục
    if (fenceIdx < en.length * 0.7) throw new Error("138 EN: fence JSON ở vị trí lạ " + fenceIdx)
    if (!/ground truth facts\n+$/.test(en.slice(0, fenceIdx)))
      console.log("138 EN: cảnh báo — trước fence không phải bullet phụ lục (vẫn cắt, kiểm tra tail)")
    const newEn = en.slice(0, fenceIdx).trimEnd() + "\n"
    if (newEn.length < en.length * 0.6) throw new Error("138 EN: cắt quá nhiều — hủy")
    const wc = countWords(newEn)

    // VI: khối JSON dịch — tìm dòng 'json' + '{' liền nhau gần cuối
    const viJson = vi.lastIndexOf("\njson\n{")
    let newVi = vi
    if (viJson >= 0 && viJson > vi.length * 0.7) {
      newVi = vi.slice(0, viJson).trimEnd() + "\n"
    } else {
      // dự phòng: tìm '"claims": [' gần cuối
      const ci = vi.indexOf('"claims": [')
      if (ci >= 0 && ci > vi.length * 0.7) {
        newVi = vi.slice(0, vi.slice(0, ci).lastIndexOf("\n")).trimEnd() + "\n"
      } else {
        console.log("138 VI: không tìm thấy khối JSON dịch — giữ nguyên (đã vá từ lần chạy trước?)")
      }
    }
    await db.article.update({
      where: { id: a138.id },
      data: { contentMd: newEn, contentVi: newVi, wordCount: wc },
    })
    console.log(`138 EN: ${en.length} → ${newEn.length} ký tự · VI: ${vi.length} → ${newVi.length} ký tự · wordCount ${a138.wordCount} → ${wc}`)
    console.log("138 EN 2 dòng cuối:", JSON.stringify(newEn.trimEnd().split("\n").slice(-2)))
    console.log("138 VI 2 dòng cuối:", JSON.stringify(newVi.trimEnd().split("\n").slice(-2)))
    en = newEn
    vi = newVi
  } else {
    console.log("138 EN: không còn fence JSON (đã vá từ lần chạy trước?)")
  }
  if (en.includes("citationNo") || vi.includes("citationNo")) throw new Error("138: vẫn còn sót citationNo sau khi vá")

  // ── 2) 133 DRAGIN — heading VI chưa dịch ──
  const p133 = await db.project.findUnique({ where: { code: "IDEA-2026-11-133" }, select: { id: true } })
  const a133 = await db.article.findFirst({
    where: { projectId: p133!.id, parentArticleId: null, status: "pending_gate2" },
    select: { id: true, contentVi: true },
  })
  if (!a133) throw new Error("133: không tìm thấy bài pending_gate2")
  const vi133 = a133.contentVi ?? ""
  if (/^##\s+Datasets and Metrics$/m.test(vi133)) {
    const occurrences = vi133.match(/^##\s+Datasets and Metrics$/gm)?.length ?? 0
    if (occurrences !== 1) throw new Error("133 VI: heading xuất hiện " + occurrences + " lần — cần xem tay")
    const fixed = vi133.replace(/^##\s+Datasets and Metrics$/m, "## Tập dữ liệu và Đo lường")
    await db.article.update({ where: { id: a133.id }, data: { contentVi: fixed } })
    console.log(`133 VI: đã dịch heading '## Datasets and Metrics' → '## Tập dữ liệu và Đo lường' (${vi133.length} → ${fixed.length} ký tự)`)
  } else {
    console.log("133 VI: không còn heading chưa dịch (đã vá từ lần chạy trước?)")
  }

  // ── 3) Xác minh lại cả 3 bài ──
  console.log("\n=== XÁC MINH SAU VÁ ===")
  for (const code of ["IDEA-2026-11-133", "IDEA-2026-11-134", "IDEA-2026-11-138"]) {
    const p = await db.project.findUnique({ where: { code }, select: { id: true } })
    const a = await db.article.findFirst({
      where: { projectId: p!.id, parentArticleId: null, status: "pending_gate2" },
      select: { contentMd: true, contentVi: true, wordCount: true },
    })
    const e = a!.contentMd ?? ""
    const v = a!.contentVi ?? ""
    const bad =
      (/citationNo/.test(e) || /citationNo/.test(v) ? "ròJSON " : "") +
      (/```json/.test(e) ? "fenceEN " : "") +
      (/[\u4e00-\u9fff]/.test(v) ? "HánVI " : "") +
      (/^##\s+Datasets and Metrics$/m.test(v) ? "headingVI-chưa-dịch " : "")
    console.log(
      `${code}: ${bad ? "✗ " + bad : "✓ sạch"} · EN ${e.length} ký tự ${a!.wordCount} từ · VI ${v.length} ký tự · EN References ${/^##\s+References\b/m.test(e)}`
    )
  }
}
main()
  .catch((e) => {
    console.error("LỖI:", e.message)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
