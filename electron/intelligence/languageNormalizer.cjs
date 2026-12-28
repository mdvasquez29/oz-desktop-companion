const replacements = new Map([
  ['calender', 'calendar'], ['calandar', 'calendar'], ['caledar', 'calendar'],
  ['eevent', 'event'], ['eevnt', 'event'], ['evnt', 'event'],
  ['remidn', 'remind'], ['remimd', 'remind'], ['remid', 'remind'],
  ['tommorow', 'tomorrow'], ['tomorow', 'tomorrow'], ['tommorrow', 'tomorrow'],
  ['minuites', 'minutes'], ['mintues', 'minutes'], ['munites', 'minutes'],
  ['tiemr', 'timer'], ['alram', 'alarm'], ['alaram', 'alarm'],
  ['plz', 'please'], ['pls', 'please'], ['wanna', 'want to'], ['gonna', 'going to'],
  ['yea', 'yeah'], ['yup', 'yes'], ['yep', 'yes'],
])

function normalizeLanguage(value) {
  return String(value || '')
    .replace(/[’‘]/g, "'")
    .replace(/\b[\w']+\b/gi, (word) => replacements.get(word.toLowerCase()) || word)
    .replace(/\s+/g, ' ')
    .trim()
}

module.exports = { normalizeLanguage }
