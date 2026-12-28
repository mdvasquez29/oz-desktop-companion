const assert = require('node:assert/strict')
const test = require('node:test')
const { askLocalModel } = require('./localModel.cjs')

test('local model adapter returns a validated Ollama reply', async () => {
  const reply = await askLocalModel('Hello', [], {
    fetchImpl: async (_url, request) => {
      const body = JSON.parse(request.body)
      assert.equal(body.stream, false)
      assert.equal(body.messages.at(-1).content, 'Hello')
      return {
        ok: true,
        json: async () => ({ message: { content: 'Hi from local Oz.' } }),
      }
    },
  })
  assert.equal(reply, 'Hi from local Oz.')
})
