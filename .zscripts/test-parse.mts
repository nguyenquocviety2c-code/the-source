import { parseJsonLoose } from '../src/lib/agents/llm'
const raw = `{"fixes":[{"find":"chặn (hiện tượng chặn)","replace":"chặn","reason":"term","note":"Thuật ngữ "chặn" đã đủ rõ ràng, không cần thêm cụm "hiện tượng chặn" gây lặp từ"},{"find":"lấn át (hiện tượng lấn át)","replace":"lấn át","reason":"term","note":"Thuật ngữ "lấn át" đã đủ rõ ràng, không cần thêm cụm "hiện tượng lấn át" gây lặp từ"}],"issues":["Đoạn bản dịch đã khá tốt, chỉ cần điều chỉnh một số thuật ngữ để ngắn gọn và thống hơn với quy ước của The Source."]}`
try {
  const out = parseJsonLoose(raw)
  console.log('PARSE OK:', JSON.stringify(out).slice(0, 200))
} catch (e) {
  console.log('PARSE FAIL:', (e as Error).message.slice(0, 200))
}
