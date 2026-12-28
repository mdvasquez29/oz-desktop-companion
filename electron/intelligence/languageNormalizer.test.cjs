const test = require('node:test')
const assert = require('node:assert/strict')
const { normalizeLanguage } = require('./languageNormalizer.cjs')

test('normalizes conservative command typos and casual shorthand', () => {
  assert.equal(normalizeLanguage('pls add this to my calender tommorow'), 'please add this to my calendar tomorrow')
  assert.equal(normalizeLanguage('yup!!!'), 'yes!!!')
})

test('does not remove punctuation or rewrite unknown words', () => {
  assert.equal(normalizeLanguage("Alex's Project: v2?"), "Alex's Project: v2?")
})
