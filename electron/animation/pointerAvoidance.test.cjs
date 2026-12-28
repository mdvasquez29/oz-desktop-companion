const test = require('node:test')
const assert = require('node:assert/strict')
const { DEFAULT_POINTER_AVOIDANCE, chooseEscapeDestination, movementSuppressionReason, updateAvoidanceLatch } = require('./pointerAvoidance.cjs')

test('pointer avoidance triggers once and requires the outer radius before re-arming', () => {
  const first = updateAvoidanceLatch({ armed: true, cooldownUntil: 0, distance: 100, now: 1000 })
  assert.deepEqual(first, { armed: false, trigger: true })
  assert.deepEqual(updateAvoidanceLatch({ armed: first.armed, cooldownUntil: 1900, distance: 100, now: 2000 }), { armed: false, trigger: false })
  assert.deepEqual(updateAvoidanceLatch({ armed: false, cooldownUntil: 1900, distance: 200, now: 2000 }), { armed: true, trigger: false })
})

test('sleep, dragging, wake transitions, reminders, and emotes outrank pointer avoidance', () => {
  const base = { dragging: false, activeEmote: false, state: 'idle', hasMessage: false, now: 1000, movementPausedUntil: 0, manualDragPauseUntil: 0, destinationPauseUntil: 0 }
  assert.equal(movementSuppressionReason({ ...base, state: 'sleeping' }), 'sleeping')
  assert.equal(movementSuppressionReason({ ...base, state: 'awake' }), 'wake_transition')
  assert.equal(movementSuppressionReason({ ...base, state: 'reminder' }), 'urgent_visible_event')
  assert.equal(movementSuppressionReason({ ...base, activeEmote: true }), 'temporary_emote')
  assert.equal(movementSuppressionReason({ ...base, dragging: true }), 'dragging')
  assert.equal(movementSuppressionReason(base), null)
})

test('escape destinations stay inside the macOS work area near every edge', () => {
  const workArea = { x: 0, y: 25, width: 1440, height: 850 }
  const size = { width: 250, height: 230 }
  for (const bounds of [
    { ...size, x: 0, y: 25 }, { ...size, x: 1190, y: 25 },
    { ...size, x: 0, y: 645 }, { ...size, x: 1190, y: 645 },
  ]) {
    const cursor = { x: bounds.x + 125, y: bounds.y + 115 }
    const target = chooseEscapeDestination({ cursor, bounds, workArea, targetDistance: DEFAULT_POINTER_AVOIDANCE.targetDistance })
    assert.ok(target.x >= workArea.x && target.x + size.width <= workArea.x + workArea.width)
    assert.ok(target.y >= workArea.y && target.y + size.height <= workArea.y + workArea.height)
  }
})
