const assert = require('node:assert/strict')
const test = require('node:test')
const { NoteStore } = require('./noteStore.cjs')

test('notes can be created, edited, and deleted independently of tasks', () => {
  const store = new NoteStore(':memory:')
  const note = store.create({ title: 'Idea', body: 'Make Oz calmer.' })
  assert.equal(store.list()[0].id, note.id)
  assert.equal(store.update(note.id, { body: 'Make Oz calmer and clearer.' }).body, 'Make Oz calmer and clearer.')
  assert.equal(store.delete(note.id).id, note.id)
  assert.equal(store.list().length, 0)
  store.close()
})
