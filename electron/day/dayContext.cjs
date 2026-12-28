function isTodayContextRequest(message) {
  const text = String(message || '').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim()
  return /\b(?:what(?:'s| is)|what am i|what i am i|what should i|what are we)\b.*\b(?:working on|doing|focus(?:ing)? on|tackling|going on)\b.*\b(?:today|right now)\b/.test(text) ||
    /\b(?:what(?:'s| is) (?:on )?my day|show me my day|give me my day|day overview)\b/.test(text)
}

function formatTodayContext(tasks, events, { calendarFailed = false } = {}) {
  const taskLines = tasks.map((task) => `• ${task.title}${task.due_time ? ` — ${task.due_time}` : ''}`)
  const eventLines = events.map((event) => {
    const time = event.allDay
      ? 'All day'
      : new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(event.start))
    return `• ${time} — ${event.title} [${event.calendarName}]`
  })
  const sections = ['Here’s what you’re working with today:']
  sections.push(`Calendar:\n${eventLines.length ? eventLines.join('\n') : calendarFailed ? 'I could not refresh Google Calendar.' : 'No events today.'}`)
  sections.push(`Tasks:\n${taskLines.length ? taskLines.join('\n') : 'No local tasks due today.'}`)
  return sections.join('\n\n')
}

function answerDateTimeRequest(message, now = new Date()) {
  const text = String(message || '').trim()
  const asksDate = /\b(?:what(?:'s| is) (?:today'?s )?date|what date is it|what day is it|what day (?:are we on|is today)|tell me (?:today'?s )?date)\b/i.test(text)
  const asksTime = /\b(?:what(?:'s| is) the time|what time is it|tell me the time|current time)\b/i.test(text)
  if (!asksDate && !asksTime) return { handled: false }
  const date = new Intl.DateTimeFormat([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(now)
  const time = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(now)
  return { handled: true, reply: asksDate && asksTime ? `It’s ${date}, ${time}.` : asksDate ? `Today is ${date}.` : `It’s ${time}.`, source: 'local_clock' }
}

module.exports = { isTodayContextRequest, formatTodayContext, answerDateTimeRequest }
