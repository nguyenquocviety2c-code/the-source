// TB yêu cầu 02/12: bài "The Foundations and Superseded Ideas of Pre-Modern RAG Systems (2020-2022)"
// phần từ "## Comparative Analysis of Pre-Modern RAG Systems" trở xuống bị lỗi → XOÁ.
// EN: cắt từ heading Comparative Analysis (gồm) đến hết ( Comparative + References + Appendix)
// VI: cắt từ "## Nguồn tham khảo" (gồm) đến hết (References + Appendix — bản VI không có mục Comparative)
// Cập nhật wordCount theo countWords(writer).
import { db } from "../../src/lib/db"
import { countWords } from "../../src/lib/agents/writer"

const ID = "f343bb6b-262a-4efb-85cf-b0b43ed7c001"
const EN_CUT = "## Comparative Analysis of Pre-Modern RAG Systems"
const VI_CUT = "## Nguồn tham khảo"

async function main() {
  const a = await db.article.findUnique({ where: { id: ID }, select: { contentMd: true, contentVi: true, wordCount: true, status: true } })
  if (!a) throw new Error("không tìm thấy bài")
  const en = a.contentMd ?? ""
  const vi = a.contentVi ?? ""

  const idxEn = en.indexOf(EN_CUT)
  const idxVi = vi.indexOf(VI_CUT)
  if (idxEn < 0) throw new Error("không thấy heading EN để cắt — có thể đã cắt rồi")
  if (idxVi < 0) throw new Error("không thấy heading VI để cắt — có thể đã cắt rồi")

  const newEn = en.slice(0, idxEn).trimEnd() + "\n"
  const newVi = vi.slice(0, idxVi).trimEnd() + "\n"
  const wc = countWords(newEn)

  await db.article.update({ where: { id: ID }, data: { contentMd: newEn, contentVi: newVi, wordCount: wc } })

  console.log("Đã cắt xong:")
  console.log(`  EN: ${en.length} → ${newEn.length} ký tự (bỏ ${en.length - newEn.length})`)
  console.log(`  VI: ${vi.length} → ${newVi.length} ký tự (bỏ ${vi.length - vi.length})`)
  console.log(`  wordCount: ${a.wordCount} → ${wc}`)
  console.log("--- EN 3 dòng cuối ---")
  console.log(newEn.trimEnd().split("\n").slice(-3).join("\n").slice(0, 400))
  console.log("--- VI 3 dòng cuối ---")
  console.log(newVi.trimEnd().split("\n").slice(-3).join("\n").slice(0, 400))
  // xác nhận không còn heading lỗi
  const after = await db.article.findUnique({ where: { id: ID }, select: { contentMd: true, contentVi: true } })
  console.log("Còn 'Comparative Analysis'?", after?.contentMd?.includes("Comparative Analysis") ?? false)
  console.log("Còn 'Nguồn tham khảo' (VI)?", after?.contentVi?.includes("Nguồn tham khảo") ?? false)
}

main().catch((e) => { console.error("LỖI:", e.message); process.exit(1) })
