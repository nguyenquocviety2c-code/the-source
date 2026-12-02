// TB chỉ thị 03/12: khôi phục lại '## Nguồn tham khảo' + 'Phụ lục nghiên cứu' cho bài
// "The Foundations and Superseded Ideas of Pre-Modern RAG Systems (2020-2022)"
// (bị cắt theo lệnh 02/12 vì phần Comparative Analysis lỗi — nay TB muốn phần
//  nguồn + phụ lục trở lại).
//
// Nguồn sự thật: bảng ArticleSource của chính bài (10 dòng có citationNo 1–10).
//   - EN '## References': dựng CƠ KHÍ — CHỈ liệt kê các số còn được trích trong
//     thân bài hiện tại (tránh nguồn mồ côi), format y khuôn chuẩn Writer.
//   - EN '## Research Appendix': GLM sinh chú giải TỪ DANH SÁCH NGUỒN THẬT
//     (title + abstract trong DB) — không bịa nguồn (quy tắc trích dẫn tuyệt đối).
//   - VI: '## Nguồn tham khảo' giữ nguyên từng mục nguồn tiếng Anh (quy tắc
//     Translator mục 4) + '## Phụ lục nghiên cứu' dịch theo đúng bộ nhãn chuẩn.
// Llm call projectId=null → phiếu vá KHÔNG trừ ngân sách charter (như phiếu dịch).
// Idempotent: bài đã có '## References' thì từ chối — TRỪ khi REGEN=1 (cắt phần
// đã nối để làm lại chỉn chu hơn).
// Chạy: (unset DATABASE_URL; bun scripts/tmp/restore-premodern-refs.ts)        — lần đầu
//      (unset DATABASE_URL; REGEN=1 bun scripts/tmp/restore-premodern-refs.ts) — làm lại appendix
import { db } from "../../src/lib/db"
import { llm } from "../../src/lib/agents/llm"
import { countWords, articleLooksTruncated } from "../../src/lib/agents/writer"
import { pubYear } from "../../src/lib/utils"
import { stripWrapperFence } from "../../src/lib/article-sanitize"
import { readFileSync, writeFileSync } from "fs"

const ID = "f343bb6b-262a-4efb-85cf-b0b43ed7c001"
const CACHE_EN = __dirname + "/premodern-appendix-en.md"

function clean(md: string): string {
  return stripWrapperFence(md).contentMd.trim()
}

async function main() {
  const REGEN = process.env.REGEN === "1"
  const a = await db.article.findUnique({
    where: { id: ID },
    select: { title: true, contentMd: true, contentVi: true, wordCount: true },
  })
  if (!a) throw new Error("không tìm thấy bài")
  let en = a.contentMd ?? ""
  let vi = a.contentVi ?? ""
  if (/^##\s+References\b/m.test(en)) {
    if (!REGEN) throw new Error("bài ĐÃ có '## References' — đã khôi phục rồi (idempotent)")
    en = en.replace(/\n*## References[\s\S]*$/, "")
    vi = vi.replace(/\n*## Nguồn tham khảo[\s\S]*$/, "")
    console.log("REGEN: đã cắt phần References/Appendix cũ để làm lại")
  }
  if (!vi) throw new Error("bài thiếu bản VI — kỳ lạ, dừng")

  // 1) Số trích dẫn còn sống trong thân bài (bỏ qua phần heading)
  const cited = new Set<number>()
  for (const m of en.matchAll(/\[([0-9,\s]+)\]/g))
    for (const n of m[1].split(",").map((s) => s.trim()).filter(Boolean)) cited.add(Number(n))
  console.log(`Số còn được trích trong thân bài: ${[...cited].sort((x, y) => x - y).join(",")}`)

  // 2) Nguồn từ ArticleSource — chỉ giữ các số được trích
  const rows = (await db.articleSource.findMany({
    where: { articleId: ID },
    include: { source: true },
    orderBy: { citationNo: "asc" },
  })).filter((r) => cited.has(r.citationNo))
  if (rows.length === 0) throw new Error("không có dòng ArticleService khớp số trích dẫn")

  // 3) Dựng References EN (cơ khí, y khuôn chuẩn: '[n] Title — Venue (Year)  ' + 'DOI: …')
  const refLines = rows.map((r) => {
    const s = r.source
    const venue = (s.venue ?? "").trim().replace(/^arXiv\.org$/i, "arXiv")
    const year = pubYear(s.pubDate)
    const head = venue ? `${s.title} — ${venue} (${year})` : `${s.title} (${year})`
    const doi = s.doi ? `DOI: ${s.doi}` : s.arxivId ? `DOI: https://arxiv.org/abs/${s.arxivId}` : null
    return `[${r.citationNo}] ${head}  \n${doi ?? "(không DOI)"}`.trim()
  })
  const refsEn = `## References\n\n${refLines.join("\n\n")}`

  // 4) Danh sách nguồn cho GLM (title + venue + year + abstract)
  const srcList = rows
    .map((r) => {
      const s = r.source
      const abs = ((s.abstract ?? "") as string).slice(0, 700)
      return `[${r.citationNo}] ${s.title} — ${(s.venue ?? "").trim() || "venue?"} (${pubYear(s.pubDate)}). Abstract: ${abs}`
    })
    .join("\n\n")
  const bodyBrief = en.slice(0, 3500)

  // 4b) Sinh Appendix EN — cache xuống file để lần chạy lại không đốt call đầu
  let appendixEn: string
  try {
    appendixEn = clean(readFileSync(CACHE_EN, "utf-8"))
    console.log(`Appendix EN (cache từ lần trước): ${appendixEn.length} ký tự`)
  } catch {
    console.log("Gọi GLM #1: sinh Research Appendix (EN)…")
    appendixEn = clean(
      await llm({
        projectId: null,
        maxTokens: 4096,
        messages: [
          {
            role: "user",
            content:
              "Bạn là WRITER của The Source (ấn phẩm nghiên cứu ML). Bài " +
              `"${a.title}" đã có phần thân bài hoàn chỉnh; nay cần dựng lại đúng chuẩn phần cuối bài.\n\n` +
              "Viết MỘT mình phần markdown sau (không thêm gì khác):\n" +
              "## Research Appendix\n" +
              "- Bắt đầu bằng dòng '**Source Annotations:**' rồi chú giải ngắn gọn cho TỪNG nguồn trong danh sách dưới đây, đánh số [n] đúng như danh sách, theo thứ tự số tăng dần.\n" +
              "- Mỗi chú giải là 1–2 câu tiếng Anh BẠN TỰ VIẾT bằng văn phong phân tích — chắt lấy ĐÓNG GÓP chính của nguồn cho chủ đề bài.\n" +
              "- Mỗi chú giải PHẢI mở đầu bằng TÊN GỌI NGẮN của chính nguồn đó (vd '[2] TruthfulRAG proposes…', '[3] CommunityKG-RAG presents…', '[6] The enterprise KG-RAG study reports…') — TUYỆT ĐỐI KHÔNG viết chữ 'X' thay tên nguồn.\n" +
              "- TUYỆT ĐỐI KHÔNG sao chép nguyên văn câu trong abstract, KHÔNG viết kiểu 'Title — Venue (Year). Abstract: …'.\n" +
              "- Kết thúc bằng '**Dataset and Metrics:**' với đúng 3 bullet: **Evaluation Datasets**, **Key Metrics**, **Implementation Parameters** — tương thích chủ đề bài (RAG giai đoạn 2020–2022: RAG của Lewis, REALM, FiD, RETRO, kNN-LM; open-domain QA; parametric vs non-parametric memory).\n\n" +
              "QUY TẮC TUYỆT ĐỐI:\n" +
              "- 100% TIẾNG ANH. KHÔNG bịa nguồn, số liệu hay dataset không có trong danh sách nguồn. Chỉ dựa trên title/abstract được cung cấp.\n" +
              "- Markdown thuần, KHÔNG code fence, KHÔNG mở/kết bài, KHÔNG mục AI disclosure.\n\n" +
              "=== DANH SÁCH NGUỒN (chỉ được dùng các số này) ===\n" +
              srcList +
              "\n\n=== THÂN BÀI (đối chiếu ngữ cảnh — KHÔNG viết lại) ===\n" +
              bodyBrief,
          },
        ],
      }),
    )
    writeFileSync(CACHE_EN, appendixEn, "utf-8")
  }
  if (!appendixEn.startsWith("## Research Appendix")) throw new Error("Appendix EN sai mở đầu: " + appendixEn.slice(0, 120))
  if (!appendixEn.includes("**Source Annotations:**") || !appendixEn.includes("**Dataset and Metrics:**"))
    throw new Error("Appendix EN thiếu nhãn bắt buộc")
  for (const r of rows)
    if (!new RegExp(`\\[${r.citationNo}\\]`).test(appendixEn))
      throw new Error(`Appendix EN thiếu chú giải [${r.citationNo}]`)
  if (/[\u4e00-\u9fff]/.test(appendixEn)) throw new Error("Appendix EN dính ký tự Hán")
  console.log(`Appendix EN: ${appendixEn.length} ký tự — ${appendixEn.split(/\n/).length} dòng`)

  // 5) Ghép EN
  const newEn = en.trimEnd() + "\n\n" + refsEn + "\n\n" + appendixEn.trimEnd() + "\n"

  // 6) Dịch Research Appendix sang VI theo quy tắc Translator — thử tối đa 3 lần
  //    (bản trước từng dính ký tự Hán → feedback lại cho GLM dịch lại)
  console.log("Gọi GLM #2: dịch Appendix sang VI…")
  const VI_LABELS =
    "2. Đổi đúng các nhãn sau: '## Research Appendix' → '## Phụ lục nghiên cứu'; '**Source Annotations:**' → '**Ghi chú nguồn:**'; '**Dataset and Metrics:**' → '**Tập dữ liệu và Đo lường:**'; '**Evaluation Datasets**' → '**Tập dữ liệu Đánh giá**'; '**Key Metrics**' → '**Đo lường Chính**'; '**Implementation Parameters**' → '**Tham số Triển khai**'.\n"
  let appendixVi = ""
  for (let attempt = 1; attempt <= 3; attempt++) {
    const feedback =
      attempt === 1
        ? ""
        : `BẢN TRƯỚC BỊ LOẠI vì dính ký tự Hán (${(appendixVi.match(/[\u4e00-\u9fff]+/g) ?? []).slice(0, 3).join(" / ")}) — dịch lại, MỌI CHỮ PHẢI LÀ TIẾNG VIỆT LATIN.\n`
    appendixVi = clean(
      await llm({
        projectId: null,
        maxTokens: 4096,
        messages: [
          {
            role: "user",
            content:
              "Bạn là TRANSLATOR của The Source. Dịch ĐOẠN markdown sau sang tiếng Việt tự nhiên, đúng thuật ngữ chuyên ngành (kèm chữ gốc trong ngoặc lần đầu nếu cần).\n\n" +
              "QUY TẮC BẮT BUỘC:\n" +
              "1. GIỮ NGUYÊN số hiệu [n] và mọi dấu markdown (**bold**, bullet '-').\n" +
              VI_LABELS +
              "3. Dịch trọn vẹn, không tóm tắt, không thêm lời mở/kết. Output chỉ chứa bản dịch.\n" +
              "4. TUYỆT ĐỐI KHÔNG lọt ký tự Hán (kiểu 进一步, 提升) — mọi chữ phải là tiếng Việt Latin. 'further improve/enhance' dịch là 'tiếp tục nâng cao / tăng cường'.\n\n" +
              feedback +
              "=== ĐOẠN CẦN DỊCH ===\n" +
              appendixEn,
          },
        ],
      }),
    )
    if (/^[\u4e00-\u9fff]/.test(appendixVi)) appendixVi = "" // an toàn
    if (!/[\u4e00-\u9fff]/.test(appendixVi)) break
    console.log(`Lần ${attempt}: bản VI vẫn dính Hán — thử lại…`)
  }
  if (!appendixVi) throw new Error("bản VI trống")
  if (!appendixVi.startsWith("## Phụ lục nghiên cứu")) throw new Error("Appendix VI sai mở đầu: " + appendixVi.slice(0, 120))
  if (!appendixVi.includes("**Ghi chú nguồn:**") || !appendixVi.includes("**Tập dữ liệu và Đo lường:**"))
    throw new Error("Appendix VI thiếu nhãn bắt buộc")
  if (/[\u4e00-\u9fff]/.test(appendixVi)) throw new Error("Appendix VI vẫn dính ký tự Hán sau 3 lần")
  console.log(`Appendix VI: ${appendixVi.length} ký tự`)

  // 7) Ghép VI — mục nguồn giữ nguyên tiếng Anh (quy tắc Translator mục 4)
  const refsVi = refsEn.replace(/^## References$/m, "## Nguồn tham khảo")
  const newVi = vi.trimEnd() + "\n\n" + refsVi + "\n\n" + appendixVi.trimEnd() + "\n"

  // 8) Ghi DB + wordCount theo countWords(Writer)
  const wc = countWords(newEn)
  await db.article.update({ where: { id: ID }, data: { contentMd: newEn, contentVi: newVi, wordCount: wc } })

  // 9) Verify
  const after = await db.article.findUnique({
    where: { id: ID },
    select: { contentMd: true, contentVi: true, wordCount: true },
  })
  console.log("\n=== KHÔI PHỤC XONG ===")
  console.log(`EN: ${en.length} → ${after!.contentMd!.length} ký tự | VI: ${vi.length} → ${after!.contentVi!.length} ký tự`)
  console.log(`wordCount: ${a.wordCount} → ${after!.wordCount}`)
  console.log(`Hoàn chỉnh theo chuẩn Writer (articleLooksTruncated): ${!articleLooksTruncated(after!.contentMd!)}`)
  console.log("EN headings cuối:", after!.contentMd!.split("\n").filter((l) => l.startsWith("#")).slice(-2).join(" | "))
  console.log("VI headings cuối:", after!.contentVi!.split("\n").filter((l) => l.startsWith("#")).slice(-2).join(" | "))
  console.log("EN 2 dòng cuối:", JSON.stringify(after!.contentMd!.trimEnd().split("\n").slice(-2)))
  console.log("--- EN Appendix (600 ký tự đầu) ---")
  console.log(appendixEn.slice(0, 600))
  console.log("--- VI Appendix (400 ký tự đầu) ---")
  console.log(appendixVi.slice(0, 400))
}

main()
  .catch((e) => {
    console.error("LỖI:", e.message)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
