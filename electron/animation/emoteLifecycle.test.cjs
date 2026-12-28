const test = require('node:test')
const assert = require('node:assert/strict')
const { anchoredResizeBounds, clampPosition, stableRestoreState } = require('./emoteLifecycle.cjs')

test('temporary emotes preserve valid coordinates and clamp invalid edges', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const size = { width: 250, height: 230 }
  assert.deepEqual(clampPosition({ x: 20, y: 30 }, size, display), { x: 20, y: 30 })
  assert.deepEqual(clampPosition({ x: 1400, y: 880 }, size, display), { x: 1190, y: 670 })
  assert.deepEqual(clampPosition({ x: -50, y: -20 }, size, display), { x: 0, y: 0 })
})

test('temporary states never restore stale thinking or companion classes', () => {
  assert.equal(stableRestoreState({ state: 'thinking', message: 'Wait' }).state, 'idle')
  assert.equal(stableRestoreState({ state: 'awake', message: 'Build' }).state, 'idle')
  assert.equal(stableRestoreState({ state: 'happy', message: 'Hi' }).state, 'happy')
})

test('wake animation restores to a clean idle state', () => {
  assert.deepEqual(stableRestoreState({ state: 'awake', message: '', userMessage: '' }), { state: 'idle', message: '', userMessage: '' })
})

test('showing and hiding a speech bubble preserves Oz bottom-center coordinates', () => {
  const display = { x: 0, y: 0, width: 1440, height: 1000 }
  const quiet = { x: 500, y: 500, width: 250, height: 230 }
  const withBubble = anchoredResizeBounds(quiet, { width: 430, height: 455 }, display)
  assert.deepEqual(withBubble, { x: 410, y: 275, width: 430, height: 455 })
  assert.equal(withBubble.x + withBubble.width / 2, quiet.x + quiet.width / 2)
  assert.equal(withBubble.y + withBubble.height, quiet.y + quiet.height)
  assert.deepEqual(anchoredResizeBounds(withBubble, { width: 250, height: 230 }, display), quiet)
})
