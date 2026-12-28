const assert = require('node:assert/strict')
const test = require('node:test')
const { TaskStore } = require('../day/taskStore.cjs')
const { answerDayRequest } = require('../day/dayBrain.cjs')
const { LanguageStore } = require('./languageStore.cjs')

test('Oz can learn and apply a user-defined scheduling phrase locally', () => {
  const tasks = new TaskStore(':memory:')
  const language = new LanguageStore(':memory:')

  const lesson = answerDayRequest(
    'Teach Oz that “buzz me” means “remind me”.',
    tasks,
    language,
  )
  const command = answerDayRequest('Buzz me in five minutes to stretch.', tasks, language)

  assert.match(lesson.reply, /buzz me/)
  assert.equal(command.source, 'local_tasks')
  assert.equal(command.task.title, 'stretch')
  assert.ok(command.task.reminder_at)
  assert.equal(language.listAliases()[0].use_count, 1)
  language.close()
  tasks.close()
})

test('learned phrases are transparent and forgettable', () => {
  const tasks = new TaskStore(':memory:')
  const language = new LanguageStore(':memory:')
  language.learnAlias('give me a nudge', 'remind me')

  const listed = answerDayRequest('What phrases have you learned?', tasks, language)
  const forgotten = answerDayRequest('Forget what “give me a nudge” means.', tasks, language)

  assert.match(listed.reply, /give me a nudge/)
  assert.match(forgotten.reply, /forgot/)
  assert.equal(language.listAliases().length, 0)
  language.close()
  tasks.close()
})
