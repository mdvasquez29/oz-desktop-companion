const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { TaskStore } = require('./taskStore.cjs')
const { parseTaskRequest } = require('./naturalLanguageTaskParser.cjs')
const { answerDayRequest } = require('./dayBrain.cjs')

const fixedNow = new Date(2026, 6, 23, 12, 0)

test('natural language reminder extracts a local due time', () => {
  const parsed = parseTaskRequest('Remind me at 3:00 PM to work on Oz.', fixedNow)
  assert.equal(parsed.title, 'work on Oz')
  assert.equal(parsed.dueTime, '15:00')
  assert.ok(parsed.reminderAt)
})

test('word-number relative reminders are understood', () => {
  const parsed = parseTaskRequest('Remind me in five minutes to test Oz.', fixedNow)
  assert.equal(parsed.title, 'test Oz')
  assert.equal(new Date(parsed.reminderAt).getTime(), fixedNow.getTime() + 5 * 60_000)
})

test('ordinary timer wording stays local instead of falling through to Gemini', () => {
  const parsed = parseTaskRequest('Set a timer for five minutes.', fixedNow)
  assert.equal(parsed.title, 'Timer')
  assert.equal(new Date(parsed.reminderAt).getTime(), fixedNow.getTime() + 5 * 60_000)
})

test('clock alarms are scheduled locally', () => {
  const parsed = parseTaskRequest('Set an alarm for 3:00 PM.', fixedNow)
  assert.equal(parsed.title, 'Alarm')
  assert.equal(parsed.dueTime, '15:00')
  assert.ok(parsed.reminderAt)
})

test('common simple and conversational phrasings route to local scheduling', () => {
  const phrases = [
    ['Can you please remind me to call Mom in 20 minutes?', 'call Mom'],
    ['In five minutes, remind me to stretch.', 'stretch'],
    ["Don't let me forget to submit the form tomorrow at 9 AM.", 'submit the form'],
    ['Ping me at noon to eat lunch.', 'eat lunch'],
    ['Wake me up at 7:30 AM.', 'Wake up'],
    ['Could you start a 10-min timer?', 'Timer'],
    ['Set an alarm for Friday at 3 PM to leave.', 'leave'],
  ]

  for (const [phrase, expectedTitle] of phrases) {
    const parsed = parseTaskRequest(phrase, fixedNow)
    assert.ok(parsed?.reminderAt, `Expected a local reminder for: ${phrase}`)
    assert.equal(parsed.title, expectedTitle)
  }
})

test('common task-list phrasings extract clean titles', () => {
  const phrases = [
    ['Add laundry to my task list.', 'laundry'],
    ['Put buy milk on my to-do list.', 'buy milk'],
    ['I have to apply for the job tomorrow.', 'apply for the job'],
    ['I want to work on my portfolio for one hour tonight.', 'work on my portfolio'],
  ]

  for (const [phrase, expectedTitle] of phrases) {
    assert.equal(parseTaskRequest(phrase, fixedNow)?.title, expectedTitle)
  }
})

test('Upcoming contains tomorrow only, while Tasks retains the broader active list', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-upcoming-'))
  const store = new TaskStore(path.join(directory, 'tasks.sqlite'))
  store.create({ title: 'Tomorrow', dueDate: '2026-07-24' })
  store.create({ title: 'Later', dueDate: '2026-07-25' })
  store.create({ title: 'Undated' })
  assert.deepEqual(store.list('upcoming', fixedNow).map((item) => item.title), ['Tomorrow'])
  assert.equal(store.list('tasks', fixedNow).length, 3)
  store.close()
})

test('tasks move between weekdays without losing identity and reorder within a day', () => {
  const store = new TaskStore(':memory:')
  const first = store.create({ title: 'First', dueDate: '2026-08-10', reminderAt: '2026-08-10T17:00:00.000Z' })
  const second = store.create({ title: 'Second', dueDate: '2026-08-10' })
  assert.notEqual(first.id, second.id)
  const moved = store.schedule(first.id, '2026-08-12')
  assert.equal(moved.id, first.id)
  assert.equal(moved.reminder_at, first.reminder_at)
  assert.equal(moved.due_date, '2026-08-12')
  store.schedule(first.id, '2026-08-10')
  store.reorder(first.id, 'up')
  assert.deepEqual(store.list('tasks').filter((task) => task.due_date === '2026-08-10').map((task) => task.title), ['First', 'Second'])
  store.close()
})

test('completed tasks leave Completed after seven days through recoverable archiving', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-completed-retention-'))
  const store = new TaskStore(path.join(directory, 'tasks.sqlite'))
  const old = store.create({ title: 'Old completed task' })
  store.complete(old.id)
  store.database.prepare("UPDATE tasks SET completed_at='2026-07-10T12:00:00.000Z' WHERE id=?").run(old.id)
  assert.equal(store.list('completed', fixedNow).length, 0)
  assert.equal(store.get(old.id).status, 'archived')
  store.close()
})

test('planning shorthand and complex task phrasing are understood', () => {
  const phrases = [
    ['Schedule dentist appointment for Friday at 2 PM.', 'dentist appointment'],
    ['Todo: email Sarah tomorrow.', 'email Sarah'],
    ['Put down finish the report for tomorrow.', 'finish the report'],
    ['I should call Mom tomorrow.', 'call Mom'],
  ]
  for (const [phrase, expectedTitle] of phrases) {
    const parsed = parseTaskRequest(phrase, fixedNow)
    assert.equal(parsed?.title, expectedTitle, phrase)
    assert.ok(parsed.dueDate, phrase)
  }
  const remembered = parseTaskRequest('Remember to take my medicine at 5 PM.', fixedNow)
  assert.equal(remembered.title, 'take my medicine')
  assert.ok(remembered.reminderAt)
})

test('ordinary conversation containing time words is not mistaken for a task', () => {
  assert.equal(parseTaskRequest('I want to know how timers work.', fixedNow), null)
  assert.equal(parseTaskRequest('Tell me a story about Friday.', fixedNow), null)
  assert.equal(parseTaskRequest('Why do alarms use snooze buttons?', fixedNow), null)
})

test('common scheduling-keyword typos are corrected conservatively', () => {
  const reminder = parseTaskRequest('Can you remidn me in five minuites to stretch?', fixedNow)
  const alarm = parseTaskRequest('Set an alram for 3 PM tomorow.', fixedNow)
  const timer = parseTaskRequest('Start a five minute tiemr.', fixedNow)

  assert.equal(reminder.title, 'stretch')
  assert.ok(reminder.reminderAt)
  assert.equal(alarm.kind, 'alarm')
  assert.equal(alarm.dueDate, '2026-07-24')
  assert.ok(timer.reminderAt)
})

test('ambiguous reminders request a time instead of guessing', () => {
  const store = new TaskStore(':memory:')
  const result = answerDayRequest('Remind me later to work on Oz.', store)
  assert.equal(result.reply, 'What time should I remind you?')
  assert.equal(store.list('all').length, 0)
  store.close()
})

test('ordinary reminder phrasing infers low-risk default times', () => {
  const now = new Date(2026, 6, 31, 10, 0, 0)
  const cases = [
    ['At 3, tell me to call the studio.', 'call the studio', '15:00'],
    ['Tomorrow morning, make sure I submit the form.', 'submit the form', '09:00'],
    ['Put working on Oz on my radar for tonight.', 'working on Oz', '19:00'],
  ]
  for (const [message, title, time] of cases) {
    const parsed = parseTaskRequest(message, now)
    assert.equal(parsed.kind, 'reminder')
    assert.equal(parsed.title, title)
    assert.equal(parsed.dueTime, time)
    assert.ok(parsed.reminderAt)
  }
})

test('addressing Oz before a reminder still creates a scheduled reminder', () => {
  const { stripOzAddress } = require('../intelligence/addressing.cjs')
  const parsed = parseTaskRequest(stripOzAddress('Oz, remind me in five minutes to work on Oz'), new Date())
  assert.equal(parsed.kind, 'reminder')
  assert.equal(parsed.title, 'work on Oz')
  assert.ok(parsed.reminderAt)
})

test('tasks persist in the store and can be completed', () => {
  const store = new TaskStore(':memory:')
  const task = store.create({ title: 'Test Oz', dueDate: '2026-07-23', priority: 'high' })
  assert.equal(store.list('all').length, 1)
  assert.equal(store.complete(task.id).status, 'completed')
  store.close()
})

test('deleting a task removes it permanently while archive remains separate', () => {
  const store = new TaskStore(':memory:')
  const deletedTask = store.create({ title: 'Delete me' })
  const archivedTask = store.create({ title: 'Archive me' })

  store.archive(archivedTask.id)
  assert.equal(store.get(archivedTask.id).status, 'archived')
  assert.equal(store.delete(deletedTask.id).title, 'Delete me')
  assert.equal(store.get(deletedTask.id), undefined)
  store.close()
})

test('a scheduled reminder survives closing and reopening the database', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-day-test-'))
  const databasePath = path.join(directory, 'oz.sqlite')
  const reminderAt = new Date(Date.now() + 60_000).toISOString()
  let store = new TaskStore(databasePath)
  const task = store.create({ title: 'Persistent reminder', reminderAt })
  store.close()

  store = new TaskStore(databasePath)
  const restored = store.get(task.id)
  assert.equal(restored.title, 'Persistent reminder')
  assert.equal(restored.reminder_at, reminderAt)
  assert.equal(restored.reminder_status, 'scheduled')
  store.close()
  fs.rmSync(directory, { recursive: true })
})

test('snoozing reschedules a delivered reminder', () => {
  const store = new TaskStore(':memory:')
  const task = store.create({ title: 'Test reminder', reminderAt: fixedNow.toISOString() })
  store.markReminderDelivered(task.id)
  const snoozed = store.snooze(task.id, 10)
  assert.equal(snoozed.reminder_status, 'scheduled')
  assert.ok(new Date(snoozed.reminder_at) > new Date())
  store.close()
})
