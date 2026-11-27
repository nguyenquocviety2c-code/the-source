import ZAI from 'z-ai-web-dev-sdk'
const zai = await ZAI.create()
// Test 1: max_tokens accepted?
try {
  const c = await zai.chat.completions.create({
    messages: [{ role: 'user', content: 'Say OK and nothing else.' }],
    max_tokens: 32,
    thinking: { type: 'disabled' },
  })
  console.log('max_tokens=32 OK →', JSON.stringify(c.choices?.[0]?.message?.content ?? c.choices?.[0]?.text ?? '').slice(0, 80))
  console.log('finish_reason:', c.choices?.[0]?.finish_reason)
} catch (e) { console.log('max_tokens ERR:', (e as Error).message.slice(0, 200)) }
// Test 2: large max_tokens
try {
  const c = await zai.chat.completions.create({
    messages: [{ role: 'user', content: 'Reply with the single word: ACK' }],
    max_tokens: 30000,
    thinking: { type: 'disabled' },
  })
  console.log('max_tokens=30000 OK →', JSON.stringify(c.choices?.[0]?.message?.content ?? '').slice(0, 60), '| finish:', c.choices?.[0]?.finish_reason)
} catch (e) { console.log('max_tokens=30000 ERR:', (e as Error).message.slice(0, 200)) }
