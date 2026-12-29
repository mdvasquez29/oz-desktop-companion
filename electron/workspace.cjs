const { answerLocally } = require('./memory/localBrain.cjs')
const { MemoryStore } = require('./memory/memoryStore.cjs')
const { answerDayRequest } = require('./day/dayBrain.cjs')
const { isTodayContextRequest, formatTodayContext, answerDateTimeRequest } = require('./day/dayContext.cjs')
const { TaskStore } = require('./day/taskStore.cjs')
const { NoteStore } = require('./notes/noteStore.cjs')
const { LanguageStore } = require('./learning/languageStore.cjs')
const { answerSocially } = require('./learning/socialBrain.cjs')
const { ProfileStore, answerProfileRequest } = require('./profile/profileStore.cjs')
const { understandMessage } = require('./intelligence/understandingEngine.cjs')
const { routeIntent } = require('./intelligence/intentRouter.cjs')
const { stripOzAddress } = require('./intelligence/addressing.cjs')
const { normalizeLanguage } = require('./intelligence/languageNormalizer.cjs')
const { localDateString } = require('./day/naturalLanguageTaskParser.cjs')
const { askModel } = require('./models/provider.cjs')
const help = require('./help.json')

function openWorkspace(file, demo, provider = askModel) {
  const tasks = new TaskStore(file)
  const notes = new NoteStore(file)
  const profile = new ProfileStore(file)
  const memory = new MemoryStore(file)
  const language = new LanguageStore(file)
  const db = tasks.database
  db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const read = key => db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value
  const save = (key, value) => db.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)').run(key, value)

  if (demo && !read('seeded')) {
    const dueDate = localDateString(new Date())
    tasks.create({ title: 'Sketch the exhibit map', dueDate, priority: 'high' })
    tasks.create({ title: 'Choose three prints', dueDate })
    notes.create({ title: 'Exhibit concept', body: 'Pair city photographs with sketches of the same streets.' })
    profile.set('identity', 'name', 'Alex', { canonical: true })
    memory.remember('The exhibition theme is urban photography.')
    save('seeded', 'yes')
  }

  function brief() {
    const events = demo ? [{ title: 'Gallery walkthrough', calendarName: 'Simulated', start: new Date().setHours(14,0,0,0) }] : []
    const summary = formatTodayContext(tasks.list('today'), events)
    return demo ? summary + '\n\nSimulated inbox: Studio · Please confirm the print size.' :
      summary.replace('Calendar:\nNo events today.', 'Calendar access is off.')
  }

  async function answer(raw, edition) {
    const model = raw.match(/^\/(gemini|local)\s+([\s\S]+)$/i)
    if (model) {
      if (demo) return 'Demo is offline. Try “Brief me” or “Show my profile”.'
      return provider(model[1].toLowerCase(), model[2], edition)
    }
    const message = normalizeLanguage(stripOzAddress(raw))
    if (/^(?:hi|hello|hey)(?:\s+oz)?[.!?]*$/i.test(message)) {
      const name = profile.getCanonical('name')?.fact_value
      return name ? `Hi ${name}! How can I help?` : 'Hi! What should I call you?'
    }
    if (demo && /^(?:check|test|verify)(?: my| all)? connections[.!?]*$/i.test(message)) return 'Demo connection status: Gmail and calendar are simulated. Gemini and Ollama are not called. Local memory, tasks, notes and reminders are active.'
    if (demo && /\b(?:check|show|read)\b.*\binbox\b/i.test(message)) return 'SIMULATED INBOX · Fictional email 1\nFrom: Jordan at Example Studio\nSubject: Aurora recording\n“Could you share a short preview of Aurora by Friday? A one-minute recording would be perfect.”\n\nTry “Suggest a reply to email 1”. No Gmail account is connected.'
    if (demo && /\b(?:suggest|draft|write)\b.*\breply\b.*\bemail\s*1\b/i.test(message)) return 'PRESET DEMO DRAFT · Not AI-generated\n\nHi Jordan,\nThanks for checking in! I’ll share a one-minute preview of Aurora by Friday, highlighting Oz’s memory, reminders and animations.\nBest,\n' + (profile.getCanonical('name')?.fact_value || 'Alex') + '\n\nNothing was sent. This is a fictional demonstration.'
    if (demo && /^(?:yes[, ]+)?send(?: it| email)?[.!?]*$/i.test(message)) return 'Demo only: no email was sent. Live Gmail actions are disabled.'
    if (/^(?:help|what can you do|show help)[?.!]*$/i.test(message)) return [help.intro, demo ? help.demo : help.local, help.outro].join('\n\n')
    const route = routeIntent(understandMessage(message))
    if (route.handler === 'day') {
      const reminder = answerDayRequest(message, tasks, language)
      if (reminder.handled) return reminder.reply
    }
    if (isTodayContextRequest(message) || /^(?:brief me|(?:my |morning |daily )?brief|show my day)[.!?]*$/i.test(message)) return brief()
    if (route.route !== 'local' && route.route !== 'model') {
      if (demo && /^(?:show (?:my )?|what's (?:on |in )?my )?(?:calendar|inbox|schedule)(?: today)?[?.!]*$/i.test(message)) return brief()
      return 'Live email, calendar and file access are disabled. Nothing was sent or changed.'
    }
    for (const handle of [
      () => answerDateTimeRequest(message),
      () => answerProfileRequest(message, profile),
      () => answerDayRequest(message, tasks, language),
      () => answerSocially(message, language),
      () => answerLocally(message, memory),
    ]) {
      const result = handle()
      if (result?.handled) return result.reply
    }
    return demo ? 'Demo uses local rules, not a chatbot service. Try “Brief me” or “Remember that I like hiking”.' :
      'Try “Show my profile”, “Brief me”, or prefix a question with /local (Ollama) or /gemini (Google).'
  }
  return { tasks, notes, answer, close() {
    for (const store of [tasks, notes, memory, language, profile]) store.close()
  } }
}

module.exports = { openWorkspace }
