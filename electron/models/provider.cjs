const { companionIdentityInstruction } = require('../edition.cjs')
const { askLocalModel } = require('./localModel.cjs')

async function askModel(kind, question, edition) {
  const identity = companionIdentityInstruction(edition)
  if (kind === 'local') {
    const answer = await askLocalModel(question, [], { identity })
    return answer ? 'Ollama · ' + answer : 'Ollama unavailable. Nothing was sent to Google.'
  }
  const key = process.env.GEMINI_API_KEY
  if (!key) return 'Gemini is not configured. No request was made.'
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  if (!/^[a-z0-9.-]+$/i.test(model)) return 'Invalid model name.'
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: identity + ' Answer only. You have no tools or permission to take actions.' }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
      }),
    })
    if (!response.ok) return 'Gemini unavailable (HTTP ' + response.status + ').'
    const data = await response.json()
    const answer = data.candidates?.[0]?.content?.parts?.map(part => part.text).join('').trim()
    return answer ? 'Gemini · ' + answer : 'Gemini returned no text.'
  } catch { return 'Gemini did not respond. Check your network or configuration.' }
}
module.exports = { askModel }
