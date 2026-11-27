// Render lại 2 ảnh bài Rescorla-Wagner (pending Cổng 2) bằng PROMPT MỚI 25/11
// (concept cụ thể + STYLE_SUFFIX cấm CJK) + QA VLM mới — ghi đè nếu qua.
// Gọi offline (không đếm budget charter — như convention golden-eval).
import ZAI from "z-ai-web-dev-sdk"
import fs from "fs/promises"

const STYLE_SUFFIX =
  ". Editorial illustration for a machine learning and social science research publication: " +
  "depict the CONCRETE scene described above with specific recognizable subjects — NOT abstract shapes, NOT generic network or flow metaphors. " +
  "If any text or labels appear in the image, they must be short, clear ENGLISH words only — " +
  "absolutely NO Chinese characters, NO Japanese kana, NO Korean hangul, no garbled pseudo-text. " +
  "No fabricated charts, graphs, axes or numeric data figures. " +
  "Muted academic palette of deep teal, ink navy and warm cream, clean geometric composition, " +
  "soft depth of field, subtle paper grain, premium magazine quality. " +
  "画面若出现文字，必须是简短清晰的英文；绝对禁止中文汉字、日文假名、韩文谚文。"

const DIR = "public/images/articles/rescorla-wagner-and-temporal-difference-learning-distinct-frameworks-convergent-"
const jobs = [
  {
    file: "s1.png", // cũ: 2 mũi tên + CHỮ TRUNG (dưới heading "Divergent Assumptions About Reward Prediction")
    concepts: [
      "A dog watching a small ringing bell and a food bowl on a laboratory table, with a curved arrow leading from the bowl back to the bell",
      "A dog looking at a bell and a food bowl on a table in a research room",
    ],
    size: "1344x768",
  },
  {
    file: "s2.png", // cũ: abstract network (dưới heading "Learning with Delayed Rewards: Divergent Predictions")
    concepts: [
      "A long room in side view: a dog waits at the entrance, a small bell stands at the middle, and a food bowl waits at the far end, with simple clock icons spaced along the floor",
      "A dog walking down a hallway toward a food bowl in the distance, passing a bell on a stand midway",
    ],
    size: "1344x768",
  },
]

const zai = await ZAI.create()

async function qaImage(b64: string): Promise<{ ok: boolean; reason?: string }> {
  const res = await zai.chat.completions.createVision({
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "You are QA-checking an AI-generated editorial illustration for a research publication. " +
              "FAIL it if: (1) ANY Chinese characters, Japanese kana or Korean hangul appear anywhere in the image, " +
              "(2) garbled or unreadable pseudo-text, (3) obviously broken/distorted geometry (melted faces, extra limbs), " +
              "(4) it looks like a fake chart or data figure with fabricated numbers (integrity risk). " +
              "Short readable ENGLISH labels are acceptable. " +
              'Answer ONLY JSON {"ok": true} or {"ok": false, "reason": "<short reason>"}',
          },
          { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
        ],
      },
    ],
    thinking: { type: "disabled" },
  })
  const raw = res.choices[0]?.message?.content ?? ""
  return JSON.parse(raw.replace(/```json|```/g, "").trim())
}

for (const j of jobs) {
  let done = false
  for (let ci = 0; ci < j.concepts.length && !done; ci++) {
    for (let attempt = 1; attempt <= 2 && !done; attempt++) {
      const prompt =
        j.concepts[ci] + STYLE_SUFFIX +
        (attempt > 1 ? " Render a clean concrete scene matching the description. If any text appears it must be short readable English only — absolutely no Chinese characters. Simple uncluttered composition." : "")
      console.log(`── ${j.file} · concept ${ci + 1} · lượt ${attempt} ──`)
      try {
        const res = await zai.images.generations.create({ prompt, size: j.size })
        const b64 = res.data?.[0]?.base64
        if (!b64) { console.log("  API trả rỗng"); continue }
        const qa = await qaImage(b64)
        console.log(`  QA: ${JSON.stringify(qa)}`)
        if (qa.ok) {
          await fs.writeFile(`${DIR}/${j.file}`, Buffer.from(b64, "base64"))
          console.log(`  >>> ĐÃ GHI ĐÈ ${j.file}`)
          done = true
        }
      } catch (e) {
        const msg = String((e as Error).message)
        console.log(`  LỖI: ${msg.includes("1301") ? "content filter 1301" : msg.slice(0, 120)}`)
      }
    }
  }
  if (!done) console.log(`>>> ${j.file}: không render được — GIỮ ảnh cũ`)
}
process.exit(0)
