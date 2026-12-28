const assert = require('node:assert/strict')
const test = require('node:test')
const { MemoryStore } = require('./memoryStore.cjs')
const { answerLocally } = require('./localBrain.cjs')

test('explicit memories are saved and retrieved locally', () => {
  const store = new MemoryStore(':memory:')
  const saved = answerLocally('remember that Project Gallery is now on Level 2', store)
  const recalled = answerLocally('what level is Project Gallery on?', store)

  assert.equal(saved.source, 'local_memory')
  assert.match(saved.reply, /saved that locally/)
  assert.match(recalled.reply, /Level 2/)
  store.close()
})

test('a repeated project fact updates instead of creating a duplicate', () => {
  const store = new MemoryStore(':memory:')
  store.remember('Project Gallery is on Level 1')
  const updated = store.remember('Project Gallery is on Level 2')
  const matches = store.search('Project Gallery', 5)

  assert.equal(updated.action, 'updated')
  assert.equal(matches.length, 1)
  assert.match(matches[0].content, /Level 2/)
  store.close()
})

test('forget archives a memory so it is no longer retrieved', () => {
  const store = new MemoryStore(':memory:')
  store.remember('Project Gallery is on Level 2')
  const forgotten = answerLocally('forget Project Gallery', store)

  assert.match(forgotten.reply, /archived/)
  assert.deepEqual(store.search('Project Gallery'), [])
  store.close()
})
