// Probe: isolate xem thành phần nào bị content filter chặn
import ZAI from "z-ai-web-dev-sdk"

const zai = await ZAI.create()
const concept = "A dog sits beside a small bell and a food bowl on a wooden table in a laboratory room"

const probes = [
  {
    name: "A: concept thuần (không suffix)",
    prompt: concept,
  },
  {
    name: "B: concept + suffix EN (không câu TQ)",
    prompt:
      concept +
      ". Editorial illustration for a machine learning and social science research publication: " +
      "depict the CONCRETE scene described above with specific recognizable subjects. " +
      "If any text or labels appear in the image, they must be short, clear ENGLISH words only — " +
      "absolutely NO Chinese characters, NO Japanese kana, NO Korean hangul, no garbled pseudo-text. " +
      "No fabricated charts, graphs, axes or numeric data figures. " +
      "Muted academic palette of deep teal, ink navy and warm cream, clean geometric composition, " +
      "soft depth of field, subtle paper grain, premium magazine quality.",
  },
  {
    name: "C: concept + câu cấm TQ (chinese only)",
    prompt: concept + " 画面若出现文字，必须是简短清晰的英文；绝对禁止中文汉字、日文假名、韩文谚文。",
  },
]

for (const p of probes) {
  try {
    const res = await zai.images.generations.create({ prompt: p.prompt, size: "1024x1024" })
    console.log(`${p.name} → OK (${res.data?.[0]?.base64?.length ?? 0} ký tự base64)`)
  } catch (e) {
    const msg = String((e as Error).message)
    console.log(`${p.name} → BỊ CHẶN: ${msg.includes("1301") ? "content filter 1301" : msg.slice(0, 100)}`)
  }
}
process.exit(0)
