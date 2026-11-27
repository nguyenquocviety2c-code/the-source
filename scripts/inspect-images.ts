// Kiểm chứng ảnh minh hoạ hiện có bằng VLM (1 lượt, không đếm budget — chỉ QA)
// Trả lời 2 câu hỏi TB: (1) ảnh trừu tượng hay minh hoạ nội dung? (2) có chữ Trung không?
import ZAI from "z-ai-web-dev-sdk"
import fs from "fs/promises"

const dirs = process.argv.slice(2)
const zai = await ZAI.create()

for (const dir of dirs) {
  const files = await fs.readdir(`public/images/articles/${dir}`)
  for (const f of files) {
    if (!f.endsWith(".png")) continue
    const b64 = (await fs.readFile(`public/images/articles/${dir}/${f}`)).toString("base64")
    const res = await zai.chat.completions.createVision({
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Answer ONLY JSON: {\"chinese\": <true if ANY Chinese/Japanese/Korean characters visible>, " +
                "\"text\": <true if any readable text at all>, " +
                "\"concrete\": <true if the image depicts a SPECIFIC recognizable subject (people, machines, experiments, scenes) vs generic abstract shapes/metaphors>, " +
                "\"desc\": \"<15-word English description of what is shown>\"}",
            },
            { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
          ],
        },
      ],
      thinking: { type: "disabled" },
    })
    const raw = res.choices[0]?.message?.content ?? ""
    try {
      const j = JSON.parse(raw.replace(/```json|```/g, "").trim())
      console.log(`${dir.slice(0, 30)}/${f} | chữTQ:${j.chinese} | cóChữ:${j.text} | cụThể:${j.concrete} | "${j.desc}"`)
    } catch {
      console.log(`${dir.slice(0, 30)}/${f} | PARSE LỖI: ${raw.slice(0, 80)}`)
    }
  }
}
process.exit(0)
