const { parseTaskRequest } = require('./naturalLanguageTaskParser.cjs')

function formatTime(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value))
}

function extractLanguageLesson(message) {
  const quoted = String(message).match(
    /(?:when i say|learn that|teach oz that)\s+[“"'](.+?)[”"']\s*(?:,?\s*(?:i mean|it means|means))\s+[“"'](.+?)[”"']/i,
  )
  if (quoted) return { phrase: quoted[1], replacement: quoted[2] }
  const plain = String(message).match(
    /^(?:please\s+)?(?:learn|remember|teach oz)\s+that\s+(.+?)\s+means\s+(.+?)[.!]?$/i,
  )
  return plain ? { phrase: plain[1], replacement: plain[2] } : null
}

function answerDayRequest(message, taskStore, languageStore) {
  const lesson = extractLanguageLesson(message)
  if (lesson && languageStore) {
    const alias = languageStore.learnAlias(lesson.phrase, lesson.replacement)
    return {
      handled: true,
      source: 'local_learning',
      reply: `Got it — when you say “${alias.phrase},” I’ll understand it as “${alias.replacement}.” This stays on your Mac.`,
    }
  }

  if (languageStore && /\b(?:what phrases have you learned|show my learned phrases|how have you learned i speak)\b/i.test(message)) {
    const aliases = languageStore.listAliases()
    return {
      handled: true,
      source: 'local_learning',
      reply: aliases.length
        ? `Your learned phrases:\n${aliases.map((alias) => `• “${alias.phrase}” → “${alias.replacement}”`).join('\n')}`
        : "You haven't taught me any personal phrases yet.",
    }
  }

  const forgetPhrase = String(message).match(
    /^(?:please\s+)?(?:forget|delete)\s+(?:the learned phrase|what)\s+[“"']?(.+?)[”"']?\s*(?:means)?[.!]?$/i,
  )?.[1]
  if (forgetPhrase && languageStore) {
    const forgotten = languageStore.forgetAlias(forgetPhrase)
    return {
      handled: true,
      source: 'local_learning',
      reply: forgotten
        ? `I forgot the personal phrase “${forgotten.phrase}.”`
        : `I couldn't find a learned phrase matching “${forgetPhrase}.”`,
    }
  }

  if (/\b(?:morning brief|good morning oz)\b/i.test(message)) {
    const tasks = taskStore.list('today')
    const overdue = tasks.filter((task) => task.due_date && task.due_date < new Date().toISOString().slice(0, 10))
    const main = tasks.find((task) => task.priority === 'high') || tasks[0]
    return {
      handled: true,
      source: 'local_brief',
      reply: [
        `Good morning. Today is ${new Intl.DateTimeFormat([], { dateStyle: 'full' }).format(new Date())}.`,
        `You have ${tasks.length} local task${tasks.length === 1 ? '' : 's'} for today.`,
        main ? `Your main focus: ${main.title}.` : 'Your day is currently open.',
        overdue.length ? `${overdue.length} item${overdue.length === 1 ? ' is' : 's are'} overdue.` : '',
        'This brief uses only information you entered into Oz.',
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }

  if (/\b(?:evening review|review my day)\b/i.test(message)) {
    const completed = taskStore.list('completed').filter(
      (task) => task.completed_at?.slice(0, 10) === new Date().toISOString().slice(0, 10),
    )
    const unfinished = taskStore.list('today')
    return {
      handled: true,
      source: 'local_review',
      reply: [
        'Evening review',
        `Completed:\n${completed.length ? completed.map((task) => `✓ ${task.title}`).join('\n') : 'Nothing marked complete yet.'}`,
        `Unfinished:\n${unfinished.length ? unfinished.map((task) => `• ${task.title}`).join('\n') : 'Nothing unfinished.'}`,
        unfinished.length ? 'Nothing will be silently moved. Open Day to complete or archive an item.' : 'You closed the loop on today.',
      ].join('\n\n'),
    }
  }

  const adapted = languageStore ? languageStore.applyAliases(message) : { message, used: [] }
  const parsed = parseTaskRequest(adapted.message)
  if (parsed?.needsTimeClarification) {
    return { handled: true, source: 'local_tasks', reply: 'What time should I remind you?' }
  }
  if (parsed) {
    const task = taskStore.create(parsed)
    languageStore?.recordExample(message, parsed.kind)
    const timing = task.reminder_at
      ? ` I’ll remind you at ${formatTime(task.reminder_at)}.`
      : task.due_date
        ? ` I planned it for ${task.due_date}.`
        : ''
    return {
      handled: true,
      source: 'local_tasks',
      reply: `Done — I added “${task.title}.”${timing}`,
      task,
    }
  }

  if (/\b(?:what(?:'s| is) on my (?:task list|tasks)|show (?:my )?tasks|what do i need to do)\b/i.test(message)) {
    const tasks = taskStore.list('today')
    return {
      handled: true,
      source: 'local_tasks',
      reply: tasks.length
        ? `Today:\n${tasks.map((task) => `• ${task.title}${task.due_time ? ` — ${task.due_time}` : ''}`).join('\n')}`
        : 'Your local task list is clear for today.',
    }
  }

  if (/\b(?:help me plan today|plan my day|what matters most today)\b/i.test(message)) {
    const tasks = taskStore.list('today')
    if (!tasks.length) {
      return { handled: true, source: 'local_planning', reply: 'Your day is open. What would you like to make meaningful?' }
    }
    const top = tasks.slice(0, 5)
    return {
      handled: true,
      source: 'local_planning',
      reply: `Today’s priorities:\n${top
        .map((task, index) => `${index + 1}. ${task.title}${task.estimated_minutes ? ` · ${task.estimated_minutes} min` : ''}`)
        .join('\n')}\n\nI kept this to five items so we do not overfill your day.`,
    }
  }

  return { handled: false }
}

module.exports = { answerDayRequest }
