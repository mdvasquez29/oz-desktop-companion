const { normalizePhrase } = require('./languageStore.cjs')

const socialIntents = [
  {
    intent: 'thanks',
    patterns: [
      /\bthank(?:s| you)(?: so much| very much| a lot)?\b/,
      /\b(?:much appreciated|i appreciate (?:it|you|that)|tysm|thx)\b/,
    ],
    replies: ["You're welcome! I'm happy to help. 💙", 'Anytime! That is what tiny Oz is here for. ✨'],
  },
  {
    intent: 'how_are_you',
    patterns: [/\bhow (?:are you|are ya|is it going|have you been)\b/, /\bwhats up oz\b/],
    replies: ["I'm doing well—curious, floating, and ready to help. How are you?"],
  },
  {
    intent: 'good_morning',
    patterns: [/\b(?:good morning|morning oz|rise and shine)\b/],
    replies: ['Good morning! What would make today feel like a good day? ☀️'],
  },
  {
    intent: 'good_night',
    patterns: [/\b(?:good night|goodnight|night oz|see you tomorrow)\b/],
    replies: ['Good night! I’ll be here when you need me. 🌙'],
  },
  {
    intent: 'goodbye',
    patterns: [/\b(?:goodbye|bye bye|bye oz|see you later|talk later|catch you later)\b/],
    replies: ['See you soon! 💙'],
  },
  {
    intent: 'apology',
    patterns: [/\b(?:im sorry|sorry oz|my bad|i apologize)\b/],
    replies: ["It's okay. We're learning together. 💙"],
  },
  {
    intent: 'praise',
    patterns: [/\b(?:youre awesome|you are awesome|great job|well done|you did great|i love you oz)\b/],
    replies: ['That means a lot to me! Tiny happy dance. ✨'],
  },
]

function parseTeachingCommand(message) {
  const text = String(message || '').trim()
  const patterns = [
    /^(?:oz[, ]+)?if i say\s+[“"'‘’]?(.+?)[”"'‘’]?\s*,?\s*(?:then\s+)?(?:you\s+)?say\s+[“"'‘’]?(.+?)[”"'‘’]?[.!]?$/i,
    /^(?:teach oz|oz[,]?\s+learn)\s+(?:that\s+)?[“"'‘’]?(.+?)[”"'‘’]?\s+means you should (?:say|reply)\s+[“"'‘’]?(.+?)[”"'‘’]?[.!]?$/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) return { trigger: match[1].trim(), response: match[2].trim().replace(/[”"'‘’]$/, '') }
  }
  return null
}

function answerSocially(message, languageStore) {
  const lesson = parseTeachingCommand(message)
  if (lesson) {
    const rule = languageStore.learnResponse(lesson.trigger, lesson.response)
    return {
      handled: true,
      source: 'local_learning',
      intent: 'teach_response',
      reply: `Learned locally: when you say “${rule.trigger},” I’ll reply “${rule.response}”`,
    }
  }

  if (/^(?:what responses have you learned|show learned responses)[?.!]?$/i.test(message.trim())) {
    const rules = languageStore.listResponses()
    return {
      handled: true,
      source: 'local_learning',
      intent: 'list_responses',
      reply: rules.length
        ? `Learned responses:\n${rules.map((rule) => `• “${rule.trigger}” → “${rule.response}”`).join('\n')}`
        : "You haven't taught me any custom responses yet.",
    }
  }

  const forget = message.match(/^(?:oz[,]?\s+)?forget (?:the response for|what to say when i say)\s+[“"'‘’]?(.+?)[”"'‘’]?[.!]?$/i)
  if (forget) {
    const removed = languageStore.forgetResponse(forget[1])
    return {
      handled: true,
      source: 'local_learning',
      intent: 'forget_response',
      reply: removed ? `I forgot my custom response for “${removed.trigger}.”` : "I couldn't find that learned response.",
    }
  }

  const learned = languageStore.findResponse(message)
  if (learned) {
    return {
      handled: true,
      source: 'local_learning',
      intent: 'learned_response',
      reply: learned.response,
    }
  }

  const normalized = normalizePhrase(message)
  for (const socialIntent of socialIntents) {
    if (socialIntent.patterns.some((pattern) => pattern.test(normalized))) {
      return {
        handled: true,
        source: 'local_social',
        intent: socialIntent.intent,
        reply: socialIntent.replies[0],
      }
    }
  }
  return { handled: false }
}

module.exports = { answerSocially, parseTeachingCommand, socialIntents }
