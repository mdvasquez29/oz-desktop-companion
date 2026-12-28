function emptyUnderstanding(message) {
  return {
    message: String(message || '').trim(),
    primaryIntent: 'general_chat',
    secondaryIntents: [],
    entities: {},
    contextNeeds: [],
    tool: null,
    requiresClarification: false,
    requiresApproval: false,
    confidence: 0.55,
  }
}

function understandMessage(message) {
  const result = emptyUnderstanding(message)
  const text = result.message

  if (/\b(?:what(?:'s| is) my (?:full )?name|who am i|what do you call me|do you remember my name|what do you know about me|show my profile)\b/i.test(text)) {
    return { ...result, primaryIntent: 'retrieve_profile', contextNeeds: ['canonical_profile'], tool: 'profile.read', confidence: 0.99 }
  }
  if (/^(?:my name is|call me|i live in|i work as|my email tone is|my personality type is|i prefer)\b/i.test(text)) {
    return { ...result, primaryIntent: 'update_profile', contextNeeds: ['canonical_profile'], tool: 'profile.write', confidence: 0.97 }
  }
  if (/\b(?:remind|alert|notify|ping)\s+me\b|\bdon['’]?t let me forget\b|\bmake sure i\b|\bat\s+\d{1,2}(?::\d{2})?\s*,?\s*tell me\b|\bput .+ on my radar\b/i.test(text)) {
    return {
      ...result,
      primaryIntent: 'create_reminder',
      secondaryIntents: ['create_task'],
      entities: { timeExpression: text.match(/\b(?:in .+?|at .+?|tomorrow(?: morning)?|tonight|this afternoon|after lunch)\b/i)?.[0] || null },
      contextNeeds: ['timezone', 'reminder_preferences'],
      tool: 'reminder.create',
      confidence: 0.92,
    }
  }
  if (/\b(?:inbox|unread emails?|reply to email|draft email)\b/i.test(text)) {
    return { ...result, primaryIntent: /reply|draft/i.test(text) ? 'reply_to_email' : 'summarize_email', tool: 'gmail.read', contextNeeds: ['email_style'], confidence: 0.9 }
  }
  if (/\b(?:add|create|put|schedule|book)\b.*\b(?:calendar|event|meeting|appointment)\b/i.test(text)) {
    return { ...result, primaryIntent: 'create_event', tool: 'calendar.write', contextNeeds: ['timezone', 'writable_calendar'], confidence: 0.91, requiresApproval: true }
  }
  if (/\b(?:calendar|schedule|events?|availability)\b/i.test(text)) {
    return { ...result, primaryIntent: 'retrieve_schedule', tool: 'calendar.read', contextNeeds: ['timezone', 'enabled_calendars'], confidence: 0.88 }
  }
  if (/\b(?:drive|file|folder|document)\b/i.test(text)) {
    return { ...result, primaryIntent: 'search_drive', tool: 'drive.search', contextNeeds: ['approved_drive_locations'], confidence: 0.75 }
  }
  return result
}

module.exports = { understandMessage }
