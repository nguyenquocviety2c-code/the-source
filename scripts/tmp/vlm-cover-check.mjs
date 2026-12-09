import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'
const b64 = fs.readFileSync('/tmp/cover-check.jpg').toString('base64')
const zai = await ZAI.create()
const res = await zai.chat.completions.create({
  messages: [
    { role: 'user', content: [
      { type: 'text', text: 'This is a book cover. Answer concisely: (1) transcribe ALL text exactly as you see it, (2) is any word misspelled or garbled, especially the Vietnamese author name with diacritics? (3) is the text legible against the background, and is the layout balanced (title top, author bottom)? (4) any visual defect?' },
      { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64}` } },
    ] },
  ],
})
console.log(res.choices[0].message.content)
