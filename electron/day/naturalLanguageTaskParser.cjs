function localDateParts(date) {
  return {
    year: date.getFullYear(),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    day: String(date.getDate()).padStart(2, '0'),
  }
}

function localDateString(date) {
  const { year, month, day } = localDateParts(date)
  return `${year}-${month}-${day}`
}

const numberWords = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  sixty: 60,
}
const amountSource = '\\d+|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|forty[ -]?five|sixty'
const unitSource = 'seconds?|secs?|minutes?|mins?|hours?|hrs?|days?'
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function quantity(value) {
  const normalized = String(value).toLowerCase().replace(/[\s-]/g, '')
  return numberWords[normalized] || Number(normalized)
}

function parseClock(message) {
  if (/\bnoon\b/i.test(message)) return '12:00'
  if (/\bmidnight\b/i.test(message)) return '00:00'

  const meridiem = message.match(/\b(?:at|for|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i)
  if (meridiem) {
    let hour = Number(meridiem[1])
    const minute = Number(meridiem[2] || 0)
    const period = meridiem[3].toLowerCase()[0]
    if (period === 'p' && hour !== 12) hour += 12
    if (period === 'a' && hour === 12) hour = 0
    if (hour > 23 || minute > 59) return null
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  }

  const twentyFourHour = message.match(/\b(?:at|for|by)\s+([01]?\d|2[0-3]):([0-5]\d)\b/i)
  if (twentyFourHour) return `${String(Number(twentyFourHour[1])).padStart(2, '0')}:${twentyFourHour[2]}`

  if (/\b(?:tomorrow|this)?\s*morning\b/i.test(message)) return '09:00'
  if (/\b(?:this\s+)?afternoon\b/i.test(message)) return '15:00'
  if (/\bafter lunch\b/i.test(message)) return '13:00'
  if (/\b(?:this\s+)?evening\b/i.test(message)) return '18:00'
  if (/\btonight\b/i.test(message)) return '19:00'

  const conversationalHour = message.match(/\bat\s+(\d{1,2})(?!\s*(?::|a\.?m\.?|p\.?m\.?))\b/i)
  if (!conversationalHour) return null
  let hour = Number(conversationalHour[1])
  if (hour < 1 || hour > 12) return null
  if (hour < 8) hour += 12
  return `${String(hour).padStart(2, '0')}:00`
}

function parseDueDate(message, now) {
  const target = new Date(now)
  if (/\bday after tomorrow\b/i.test(message)) {
    target.setDate(target.getDate() + 2)
    return localDateString(target)
  }
  if (/\btomorrow\b/i.test(message)) {
    target.setDate(target.getDate() + 1)
    return localDateString(target)
  }
  if (/\b(today|tonight|this morning|this afternoon|this evening)\b/i.test(message)) {
    return localDateString(target)
  }

  const weekdayMatch = message.match(
    /\b(?:(this|next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
  )
  if (weekdayMatch) {
    const requestedDay = weekdays.indexOf(weekdayMatch[2].toLowerCase())
    let daysAhead = (requestedDay - target.getDay() + 7) % 7
    if (daysAhead === 0 || (weekdayMatch[1] || '').toLowerCase() === 'next') daysAhead ||= 7
    target.setDate(target.getDate() + daysAhead)
    return localDateString(target)
  }

  const numericDate = message.match(/\b(?:on\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/)
  if (numericDate) {
    let year = numericDate[3] ? Number(numericDate[3]) : target.getFullYear()
    if (year < 100) year += 2000
    const candidate = new Date(year, Number(numericDate[1]) - 1, Number(numericDate[2]))
    if (!numericDate[3] && candidate < new Date(target.getFullYear(), target.getMonth(), target.getDate())) {
      candidate.setFullYear(candidate.getFullYear() + 1)
    }
    if (
      candidate.getMonth() === Number(numericDate[1]) - 1 &&
      candidate.getDate() === Number(numericDate[2])
    ) {
      return localDateString(candidate)
    }
  }
  return null
}

function combineLocal(dateString, timeString) {
  if (!dateString || !timeString) return null
  const [year, month, day] = dateString.split('-').map(Number)
  const [hour, minute] = timeString.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute).toISOString()
}

function parseRelativeDelay(message, allowFor = false) {
  const prefixes = allowFor ? '(?:in|for)' : 'in'
  const match =
    message.match(new RegExp(`\\b${prefixes}\\s+(${amountSource})[ -]?(${unitSource})\\b`, 'i')) ||
    (allowFor
      ? message.match(new RegExp(`\\b(${amountSource})[ -]?(${unitSource})\\s+timer\\b`, 'i'))
      : null)
  if (!match) return null
  const amount = quantity(match[1])
  const unit = match[2].toLowerCase()
  if (/^d/.test(unit)) return amount * 24 * 60 * 60_000
  if (/^h/.test(unit)) return amount * 60 * 60_000
  if (/^s/.test(unit)) return amount * 1000
  return amount * 60_000
}

function stripTiming(value) {
  return value
    .replace(new RegExp(`\\b(?:in|for)\\s+(?:${amountSource})[ -]?(?:${unitSource})\\b`, 'gi'), '')
    .replace(/\b(?:at|by|for)?\s*\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/gi, '')
    .replace(/\b(?:at|by|for)\s+(?:[01]?\d|2[0-3]):[0-5]\d\b/gi, '')
    .replace(/\b(?:at\s+)?(?:noon|midnight)\b/gi, '')
    .replace(/\b(?:(?:on|for)\s+)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/gi, '')
    .replace(/\b(?:(?:on|for)\s+)?(?:(?:this|next)\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, '')
    .replace(/\b(?:(?:on|for)\s+)?(?:today|tomorrow|tonight|day after tomorrow|this morning|this afternoon|this evening|later)\b/gi, '')
}

function cleanTitle(value) {
  return stripTiming(value)
    .replace(/\b(?:to|on) my (?:task list|tasks?|to-?do list|list)\b/gi, '')
    .replace(/\b(?:as a task|as high priority|as low priority)\b/gi, '')
    .replace(/^\s*to\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[,;:\s]+|[,;:.!?\s]+$/g, '')
    .trim()
}

function normalizeCommandTypos(value) {
  return value
    .replace(/\b(?:remidn|remimd|remid)\b/gi, 'remind')
    .replace(/\b(?:tomm?orow|tomor+ow)\b/gi, 'tomorrow')
    .replace(/\b(?:minuites|mintues|munites)\b/gi, 'minutes')
    .replace(/\btiemr\b/gi, 'timer')
    .replace(/\b(?:alram|alaram)\b/gi, 'alarm')
}

function extractTitle(clean, kind) {
  if (kind === 'timer' || kind === 'alarm') {
    const afterDuration = clean.match(
      new RegExp(`\\b(?:${amountSource})[ -]?(?:${unitSource})\\s+(?:to|for)\\s+(.+)$`, 'i'),
    )?.[1]
    const afterAlarmTime = clean.match(
      /\b(?:a\.?m\.?|p\.?m\.?|noon|midnight)\s+(?:to|for)\s+(.+)$/i,
    )?.[1]
    const purpose = afterDuration || afterAlarmTime
    return cleanTitle(purpose || (kind === 'alarm' ? 'Alarm' : 'Timer'))
  }

  const reminderPatterns = [
    /\b(?:remind|alert|notify|ping)\s+me(?:\s+again)?(?:\s+to|\s+that)?\s+(.+)$/i,
    /\bremember(?:\s+for\s+me)?\s+to\s+(.+)$/i,
    /\bdon['’]?t\s+let\s+me\s+forget(?:\s+to)?\s+(.+)$/i,
    /\bmake\s+sure\s+i(?:\s+remember)?(?:\s+to)?\s+(.+)$/i,
    /\bwake\s+me(?:\s+up)?(?:\s+to)?\s*(.*)$/i,
    /\btell\s+me(?:\s+to)?\s+(.+)$/i,
    /\bput\s+(.+?)\s+on\s+my\s+radar\b/i,
  ]
  if (kind === 'reminder') {
    for (const pattern of reminderPatterns) {
      const candidate = clean.match(pattern)?.[1]
      const cleaned = candidate ? cleanTitle(candidate) : ''
      if (cleaned) return cleaned
    }
    return /\bwake\s+me/i.test(clean) ? 'Wake up' : 'Reminder'
  }

  return cleanTitle(
    clean
      .replace(/^(?:hey\s+oz[, ]*|oz[, ]*)/i, '')
      .replace(/^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/i, '')
      .replace(/^(?:add|create|put|make|schedule|plan)\s+(?:down\s+)?(?:a\s+)?(?:new\s+)?(?:task\s+to\s+)?/i, '')
      .replace(/^(?:to-?do|task)\s*:\s*/i, '')
      .replace(/^i\s+(?:need|have|want|got|should)\s+to\s+/i, '')
      .replace(/^i\s+should\s+/i, '')
      .replace(/^i['’]?ve\s+got\s+to\s+/i, '')
      .replace(/^gotta\s+/i, ''),
  )
}

function parseTaskRequest(message, now = new Date()) {
  const clean = normalizeCommandTypos(String(message || '').trim())
  if (!clean) return null

  const isTimer = /\b(?:set|start|make|create)\b.*\btimer\b/i.test(clean)
  const isAlarm = /\b(?:set|start|make|create)\b.*\balarm\b/i.test(clean)
  const isReminder =
    /\b(?:remind|alert|notify|ping)\s+me\b/i.test(clean) ||
    /\bremember(?:\s+for\s+me)?\s+to\b/i.test(clean) ||
    /\bdon['’]?t\s+let\s+me\s+forget\b/i.test(clean) ||
    /\bmake\s+sure\s+i\b/i.test(clean) ||
    /\bwake\s+me(?:\s+up)?\b/i.test(clean) ||
    /\bat\s+\d{1,2}(?::\d{2})?\s*,?\s*tell\s+me\b/i.test(clean) ||
    /\bput\s+.+?\s+on\s+my\s+radar\b/i.test(clean)
  const explicitTask =
    /\b(?:add|create|put|make)\b.*\b(?:tasks?|task list|to-?do list|my list)\b/i.test(clean) ||
    /^(?:hey\s+oz[, ]*|oz[, ]*)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:add|create)\s+/i.test(clean) ||
    /^(?:hey\s+oz[, ]*|oz[, ]*)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:schedule|plan|put\s+down)\s+/i.test(clean) ||
    /^(?:to-?do|task)\s*:/i.test(clean) ||
    /\bi\s+(?:need|have|got)\s+to\b/i.test(clean) ||
    (/\bi\s+should\b/i.test(clean) && Boolean(parseDueDate(clean, now) || parseClock(clean))) ||
    /\bi['’]?ve\s+got\s+to\b/i.test(clean) ||
    /\bgotta\b/i.test(clean)
  const timedWant = /\bi\s+want\s+to\b/i.test(clean) && Boolean(
    parseDueDate(clean, now) || parseRelativeDelay(clean) || parseClock(clean),
  )
  if (!isTimer && !isAlarm && !isReminder && !explicitTask && !timedWant) return null

  const kind = isTimer ? 'timer' : isAlarm ? 'alarm' : isReminder ? 'reminder' : 'task'
  const dueDate = parseDueDate(clean, now)
  const dueTime = parseClock(clean)
  const relativeDelay = parseRelativeDelay(clean, isTimer)
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  let reminderAt = null

  if (relativeDelay !== null && kind !== 'task') {
    reminderAt = new Date(now.getTime() + relativeDelay).toISOString()
  } else if (kind !== 'task' && dueTime) {
    let reminderDate = dueDate || localDateString(now)
    let combined = combineLocal(reminderDate, dueTime)
    if (!dueDate && new Date(combined) <= now) {
      reminderDate = localDateString(tomorrow)
      combined = combineLocal(reminderDate, dueTime)
    }
    reminderAt = combined
  }

  const duration = clean.match(new RegExp(`\\bfor\\s+(${amountSource})[ -]?(${unitSource})\\b`, 'i'))
  let estimatedMinutes = null
  if (duration && kind === 'task') {
    const amount = quantity(duration[1])
    estimatedMinutes = /^h/i.test(duration[2]) ? amount * 60 : /^d/i.test(duration[2]) ? amount * 1440 : amount
  }
  const priority = /\b(top|high|main|urgent|important) priority\b|\burgent\b/i.test(clean)
    ? 'high'
    : /\blow priority\b|\bnot urgent\b/i.test(clean)
      ? 'low'
      : 'none'

  return {
    title: extractTitle(clean, kind) || 'Untitled task',
    dueDate: dueDate || (reminderAt ? localDateString(new Date(reminderAt)) : null),
    dueTime: dueTime || (reminderAt ? new Date(reminderAt).toTimeString().slice(0, 5) : null),
    reminderAt,
    estimatedMinutes,
    priority,
    needsTimeClarification: kind !== 'task' && !reminderAt,
    kind,
  }
}

module.exports = { parseTaskRequest, localDateString }
