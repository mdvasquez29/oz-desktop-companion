const test = require('node:test')
const assert = require('node:assert/strict')
const { stripOzAddress } = require('./addressing.cjs')

test('directly addressing Oz does not change the underlying request', () => {
  assert.equal(stripOzAddress("Oz, what's on my calendar?"), "what's on my calendar?")
  assert.equal(stripOzAddress('Hey Oz: remind me in five minutes'), 'remind me in five minutes')
  assert.equal(stripOzAddress('oz thank you'), 'thank you')
  assert.equal(stripOzAddress('Oz, remind me tomorrow'), 'remind me tomorrow')
  assert.equal(stripOzAddress('Hey Oz: add a note'), 'add a note')
})
