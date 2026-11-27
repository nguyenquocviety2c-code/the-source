import ZAI from 'z-ai-web-dev-sdk'
const zai = await ZAI.create()
const VI_RE = /[ăâêôơưĂÂÊÔƠƯĐđáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/
const sys = 'You are the WRITER of The Source. Continue the article fragment below exactly from where it stops. Output ONLY the continuation in 100% English. Complete the interrupted sentence first.'
const fragment = 'For example, in studies where animals must choose between smaller immediate rewards and larger delayed rewards, the pattern of choices is consistent with TD learning\'s temporal discounting, with discount rates that vary depending on the'
const completion = await zai.chat.completions.create({
  messages: [
    { role: 'assistant', content: sys },
    { role: 'user', content: `=== ARTICLE FRAGMENT (ends mid-sentence) ===\n${fragment}\n\nComplete the interrupted sentence, then add one more paragraph. Output continuation only.` },
  ],
  max_tokens: 2048,
  thinking: { type: 'disabled' },
})
const out = completion.choices[0]?.message?.content ?? ''
console.log('OUTPUT:', JSON.stringify(out.slice(0, 900)))
const matches = out.match(new RegExp(VI_RE.source, 'g'))
console.log('VI chars found:', JSON.stringify(matches))
