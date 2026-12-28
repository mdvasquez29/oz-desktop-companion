function extractCommand(message, pattern) {
  return String(message).match(pattern)?.[1]?.trim().replace(/[?.!]+$/, '') || ''
}

function formatMemory(memory) {
  return `I remember: ${memory.content}`
}

function answerLocally(message, memoryStore) {
  if (/\b(?:favou?rite|preferred) colou?r\b/i.test(message)) {
    const memories = memoryStore.listCategory('preference')
    const match = memories.find(row => /\b(?:i (?:like|love|prefer)|my favou?rite colou?r is)\s+(?:purple|blue|green|red|yellow|orange|pink|black|white|violet|teal)\b/i.test(row.content))
    return { handled: true, source: 'local_memory', reply: match
      ? `You told me: ${match.content}. Liking a color does not necessarily mean it is your favorite.`
      : 'You have not told me a color preference yet.' }
  }
  const rememberContent = extractCommand(
    message,
    /^(?:please\s+)?(?:remember(?:\s+that)?|save this|keep this for later)\s*:?\s*(.+)$/i,
  )
  if (rememberContent) {
    const result = memoryStore.remember(rememberContent)
    const verb = result.action === 'updated' ? 'updated' : result.action === 'unchanged' ? 'already remember' : 'saved'
    return {
      handled: true,
      source: 'local_memory',
      reply:
        result.action === 'unchanged'
          ? `I already remember that about ${result.memory.subject}.`
          : `I ${verb} that locally under ${result.memory.category}: “${result.memory.content}”`,
      memoryIds: [result.memory.id],
    }
  }

  const memoryQuery =
    extractCommand(message, /^(?:what do you remember about|where did we leave off with)\s+(.+)$/i) ||
    extractCommand(message, /^what (?:level|phase) is (.+?) (?:on|in)[?.!]*$/i)
  if (memoryQuery) {
    const matches = memoryStore.search(memoryQuery, 5)
    return {
      handled: true,
      source: 'local_memory',
      reply: matches.length
        ? matches.map(formatMemory).join('\n')
        : `I don't have a saved memory about ${memoryQuery} yet.`,
      memoryIds: matches.map((memory) => memory.id),
    }
  }

  const forgetQuery = extractCommand(message, /^(?:please\s+)?forget(?:\s+about)?\s+(.+)$/i)
  if (forgetQuery) {
    const archived = memoryStore.archive(forgetQuery)
    return {
      handled: true,
      source: 'local_memory',
      reply: archived
        ? `I archived that memory about ${archived.subject}.`
        : `I couldn't find a saved memory about ${forgetQuery}.`,
      memoryIds: archived ? [archived.id] : [],
    }
  }

  if (/\b(?:what time is it|current time)\b/i.test(message)) {
    return {
      handled: true,
      source: 'local_capability',
      reply: `It is ${new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date())}.`,
      memoryIds: [],
    }
  }

  if (/\b(?:what(?:'s| is) (?:today|the date)|what day is it)\b/i.test(message)) {
    return {
      handled: true,
      source: 'local_capability',
      reply: `Today is ${new Intl.DateTimeFormat([], { dateStyle: 'full' }).format(new Date())}.`,
      memoryIds: [],
    }
  }

  if (/\bwhat can you do\b/i.test(message)) {
    return {
      handled: true,
      source: 'local_capability',
      reply:
        'I can remember facts, learn replies, add tasks, set reminders and summarize your day. Try “Brief me”.',
      memoryIds: [],
    }
  }

  return { handled: false, source: null, reply: '', memoryIds: [] }
}

module.exports = { answerLocally }
