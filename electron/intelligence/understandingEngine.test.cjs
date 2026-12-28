const test = require('node:test')
const assert = require('node:assert/strict')
const { understandMessage } = require('./understandingEngine.cjs')
const { routeIntent } = require('./intentRouter.cjs')

test('natural profile questions use canonical profile context', () => {
  for (const message of ["What's my name?", 'Who am I?', 'What do you call me?', 'Do you remember my name?']) {
    const understanding = understandMessage(message)
    assert.equal(understanding.primaryIntent, 'retrieve_profile')
    assert.deepEqual(understanding.contextNeeds, ['canonical_profile'])
    assert.equal(routeIntent(understanding).handler, 'profile')
  }
})

test('varied reminder language selects the reminder tool', () => {
  for (const message of [
    'Remind me at 3 to call the studio.',
    "Don't let me forget laundry in twenty minutes.",
    'Tomorrow morning, make sure I submit the form.',
    'At 3, tell me to call Alex.',
    'Put working on Oz on my radar for tonight.',
  ]) {
    const understanding = understandMessage(message)
    assert.equal(understanding.primaryIntent, 'create_reminder')
    assert.equal(understanding.tool, 'reminder.create')
  }
})

test('Drive intent is recognized without pretending the unavailable tool works', () => {
  const understanding = understandMessage('Find my latest portfolio file in Drive.')
  assert.equal(understanding.primaryIntent, 'search_drive')
  assert.equal(routeIntent(understanding).route, 'unavailable_tool')
})

test('Calendar intent does not require the user to say today', () => {
  for (const message of ["What's on my calendar?", 'Check my schedule', 'Show my events']) {
    const understanding = understandMessage(message)
    assert.equal(understanding.primaryIntent, 'retrieve_schedule')
    assert.equal(routeIntent(understanding).handler, 'calendar')
  }
})

test('Calendar creation is distinguished from calendar reading and requires approval', () => {
  const understanding = understandMessage('put an Oz test meeting on my calendar tomorrow at 3 PM')
  assert.equal(understanding.primaryIntent, 'create_event')
  const route = routeIntent(understanding)
  assert.equal(route.handler, 'calendar')
  assert.equal(route.approval, true)
})
