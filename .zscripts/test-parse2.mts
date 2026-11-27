import { parseJsonLoose } from '../src/lib/agents/llm'
const raw = `{"fixes":[{"find":"chặn (hiện tượng chặn)","replace":"chặn","reason":"term","note":"Thuật ngữ "chặn" đã đủ rõ ràng, không cần thêm cụm "hiện tượng chặn" gây lặp từ"},{"find":"lấn át (hiện tượng lấn át)","replace":"lấn át","reason":"term","note":"Thuật ngữ "lấn át" đã đủ rõ ràng, không cần thêm cụm "hiện tượng lấn át" gây lặp từ"},{"find":"thực nghiệm chuẩn đoán","replace":"thực nghiệm","reason":"term","note":"Thuật ngữ chuẩn trong tâm lý học nhận thức là "thực nghiệm", không phải "thực nghiệm chuẩn đoán"},{"find":"học theo độ sai lệch theo thời gian (temporal difference learning)","replace":"học theo độ sai lệch thời gian","reason":"term","note":"Cụm từ "học theo độ sai lệch theo thời gian" quá dài và không tự nhiên, nên rút gọn thành "học theo độ sai lệch thời gian" vẫn giữ nguyên nghĩa"},{"find":"khuôn khổ tính toán","replace":"khung tính toán","reason":"term","note":"Theo quy ước thuật ngữ của The Source, "framework" dịch là "khung", không phải "khuôn khổ"}],"issues":["Đoạn bản dịch đã khá tốt, chỉ cần điều chỉnh một số thuật ngữ để ngắn gọn và thống hơn với quy ước của The Source."]}`
try {
  const out = parseJsonLoose(raw)
  console.log('PARSE OK fixes:', (out as any).fixes.length)
} catch (e) {
  console.log('PARSE FAIL:', (e as Error).message.slice(0, 300))
}
