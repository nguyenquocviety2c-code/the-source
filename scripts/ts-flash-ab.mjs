// ts-flash-ab.mjs — A/B test chất lượng dịch EN→VI: model mặc định vs glm-4.5-flash
// Lấy đúng bài pending_gate2 của RAGS-00 (bài TB đang đọc ở Cổng 2), dùng đúng
// VI_CHUNK_PROMPT sản xuất. Gọi SDK TRỰC TIẾP (không qua chargeLlm — không tốn budget).
import { PrismaClient } from "@prisma/client";
import ZAI from "z-ai-web-dev-sdk";
import { writeFileSync } from "fs";

const PROJECT_ID = "156d5b59-2c57-4961-8bac-41c56b832eac"; // RAGS-00
const GLOSSARY =
  "THUẬT NGỮ CHUẨN (BẮT BUỘC): generative AI = AI sinh tạo · paradox = nghịch lý · agentic AI = AI tác nhân · " +
  "authorship = quyền tác giả · credit (ghi nhận đóng góp) = ghi công · framework = khung · lone genius = thiên tài đơn độc · " +
  "double machine learning = học máy kép · blind variation = biến dị ngẫu nhiên · selective retention = duy trì có chọn lọc · " +
  "audit = kiểm toán · sensitivity analysis = phân tích độ nhạy cảm. TUYỆT ĐỐI không bịa từ Hán Việt không tồn tại (như 'mạo chừ', 'sinh thách').";
const PROMPT =
  "Bạn là TRANSLATOR của The Source (ấn phẩm nghiên cứu ML × Khoa học xã hội). Dịch ĐOẠN bài nghiên cứu EN → tiếng Việt tự nhiên, mạch lạc, đúng thuật ngữ chuyên ngành (kèm chữ gốc trong ngoặc lần đầu nếu cần). QUY TẮC BẮT BUỘC:\n" +
  "1. GIỮ NGUYÊN số hiệu trích dẫn [n], mọi link, mọi dòng markdown (# heading, bảng, danh sách, **bold**, *italic*).\n" +
  "2. GIỮ NGUYÊN CHÍNH XÁC từng dòng hình ảnh markdown ![alt](url) — không dịch alt, không xoá, không đổi URL, giữ đúng vị trí.\n" +
  "3. " + GLOSSARY + "\n" +
  "4. Mục 'References' đổi tiêu đề thành 'Nguồn tham khảo' nhưng GIỮ NGUYÊN từng mục nguồn tiếng Anh (không dịch tên bài báo/tác giả); các mục 'AI Disclosure' → 'Tuyên bố AI', 'Research Appendix' → 'Phụ lục nghiên cứu' (dịch nội dung bên trong).\n" +
  "5. Đây là 1 đoạn GIỮA bài — dịch LIÊN TỤC, TRỌN VẸN: không tóm tắt, không lược bớt câu nào, không thêm lời mở/ kết. Output CHỈ chứa bản dịch của đoạn, không bọc markdown code fence.";
const TITLE_PROMPT =
  "Bạn là TRANSLATOR của The Source. Dịch tiêu đề bài nghiên cứu sau sang tiếng Việt tự nhiên, CHÍNH XÁC THUẬT NGỮ, VIẾT HOA TOÀN BỘ (quy ước tiêu đề VI của ấn phẩm). " +
  GLOSSARY +
  " Chỉ trả về DUY NHẤT tiêu đề đã dịch, không giải thích, không dấu ngoặc kép.";

const p = new PrismaClient();
const rows = await p
  .$queryRawUnsafe(
    `SELECT title, "contentMd" FROM "Article" WHERE status='pending_gate2' AND "projectId"='${PROJECT_ID}' LIMIT 1`
  )
  .catch(() => []);
if (!rows.length) {
  console.log("KHÔNG TÌM THẤY BÀI pending_gate2 của RAGS-00");
  process.exit(1);
}
const art = rows[0];
const body = String(art.contentMd).replace(/^#\s+.+\n?/, "");
const chunk = body.slice(0, 2300);
console.log(`Bài: ${art.title}`);
console.log(`Chunk thử: ${chunk.length} ký tự đầu thân bài\n`);

const metrics = (en, vi) => ({
  tỷLệDài: (vi.length / en.length).toFixed(2),
  ảnhEn: (en.match(/^!\[/gm) || []).length,
  ảnhVi: (vi.match(/^!\[/gm) || []).length,
  tríchDẫnEn: (en.match(/\[\d+\]/g) || []).length,
  tríchDẫnVi: (vi.match(/\[\d+\]/g) || []).length,
  thuậtNgữCấm: ["mạo chừ", "sinh thách", "tác quyền"].filter((t) => vi.includes(t)),
});

const zai = await ZAI.create();
async function call(label, extra) {
  const t0 = Date.now();
  try {
    const c = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: PROMPT },
        { role: "user", content: chunk },
      ],
      thinking: { type: "disabled" },
      ...extra,
    });
    const out = String(c.choices[0]?.message?.content ?? "");
    console.log(
      `[${label}] model_phục_vụ=${c.model ?? "?"} · ${Date.now() - t0}ms · ${out.length} ký tự · ${JSON.stringify(metrics(chunk, out))}`
    );
    return out;
  } catch (e) {
    console.log(`[${label}] LỖI: ${String(e.message).slice(0, 200)}`);
    return null;
  }
}

const defOut = await call("MẶC ĐỊNH — không chỉ định model", {});
let flashOut = await call("CHỈ ĐỊNH model=glm-4.5-flash", { model: "glm-4.5-flash" });
if (!flashOut) {
  for (const m of ["glm-4.5-air", "glm-4-flash", "glm-4.5f"]) {
    const alt = await call(`thử tên khác: ${m}`, { model: m });
    if (alt) {
      flashOut = alt;
      break;
    }
  }
}
if (defOut) writeFileSync("/tmp/ts-ab-default.md", defOut);
if (flashOut) writeFileSync("/tmp/ts-ab-flash.md", flashOut);

// Tiêu đề — 1 call mỗi bên (rẻ, test quy ước VIẾT HOA)
try {
  const td = await zai.chat.completions.create({
    messages: [
      { role: "assistant", content: TITLE_PROMPT },
      { role: "user", content: art.title },
    ],
    thinking: { type: "disabled" },
  });
  console.log(`\n[TIÊU ĐỀ · mặc định · model=${td.model ?? "?"}] ${td.choices[0]?.message?.content}`);
  if (flashOut) {
    const tf = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: TITLE_PROMPT },
        { role: "user", content: art.title },
      ],
      thinking: { type: "disabled" },
      model: "glm-4.5-flash",
    });
    console.log(`[TIÊU ĐỀ · flash] ${tf.choices[0]?.message?.content}`);
  }
} catch (e) {
  console.log("TIÊU ĐỀ lỗi: " + String(e.message).slice(0, 150));
}
await p.$disconnect();

console.log("\n================ ĐOẠN EN GỐC ================\n" + chunk);
console.log("\n================ BẢN DỊCH · MODEL MẶC ĐỊNH ================\n" + (defOut ?? "(lỗi)"));
console.log("\n================ BẢN DỊCH · GLM-4.5-FLASH ================\n" + (flashOut ?? "(lỗi)"));
