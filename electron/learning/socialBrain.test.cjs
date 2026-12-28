const test = require('node:test')
const assert = require('node:assert/strict')
const { LanguageStore } = require('./languageStore.cjs')
const { answerSocially } = require('./socialBrain.cjs')

test('common gratitude variations are answered locally', () => {
  const language = new LanguageStore(':memory:')
  for (const phrase of ['Thank you!', 'Thanks so much', 'I appreciate it', 'tysm']) {
    const answer = answerSocially(phrase, language)
    assert.equal(answer.intent, 'thanks')
    assert.match(answer.reply, /welcome|anytime/i)
  }
  language.close()
})

test('the user can teach, use, list, and forget a custom response', () => {
  const language = new LanguageStore(':memory:')
  const taught = answerSocially("Oz, if I say sparkle time, say let's sparkle!", language)
  const used = answerSocially('Sparkle time!', language)
  const listed = answerSocially('Show learned responses', language)
  const forgotten = answerSocially('Forget the response for sparkle time', language)

  assert.equal(taught.intent, 'teach_response')
  assert.equal(used.reply, "let's sparkle")
  assert.match(listed.reply, /sparkle time/)
  assert.equal(forgotten.intent, 'forget_response')
  assert.equal(answerSocially('Sparkle time!', language).handled, false)
  language.close()
})
