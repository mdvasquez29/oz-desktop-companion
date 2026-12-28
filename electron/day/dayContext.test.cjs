const test = require('node:test')
const assert = require('node:assert/strict')
const { isTodayContextRequest, formatTodayContext, answerDateTimeRequest } = require('./dayContext.cjs')

test('recognizes natural My Day questions including Alex word order', () => {
  for (const phrase of [
    'what am I working on today',
    'what i am i working on today',
    "what's going on today?",
    'what should I focus on today',
    'show me my day',
  ]) assert.equal(isTodayContextRequest(phrase), true, phrase)
})

test('a day summary combines trusted Calendar events and local tasks', () => {
  const reply = formatTodayContext(
    [{ title: 'Finish Oz', due_time: '14:00' }],
    [{ title: 'Design review', allDay: false, start: '2026-07-31T09:00:00-07:00', calendarName: 'Work' }],
  )
  assert.match(reply, /Design review/)
  assert.match(reply, /Finish Oz/)
})

test('Oz answers day and time from the trusted local clock', () => {
  const now = new Date(2026, 7, 1, 14, 5)
  assert.match(answerDateTimeRequest('Oz what day is it?', now).reply, /Saturday, August 1, 2026/)
  assert.match(answerDateTimeRequest('what time is it', now).reply, /2:05/)
  assert.equal(answerDateTimeRequest('what time should I schedule lunch?', now).handled, false)
})
