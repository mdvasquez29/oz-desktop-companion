

function normalizeCommand(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[!?.,]/g, '')
}

export function getOzReflex(message) {
  const command = normalizeCommand(message)
  const wordCount = command.split(/\s+/).filter(Boolean).length

  // Reflexes are intentionally limited to short, explicit expressions. They run
  // in the renderer before the message reaches Oz's intent router, so allowing a
  // word such as "thinking" inside long prose would swallow longer messages,
  // Calendar requests, and ordinary conversation.
  if (wordCount > 10) return null

  if (/\b(remind|remember|task|calendar|email|teach|if i say|when i say|note|timer)\b/.test(command)) return null

  if (/\b(?:oz\s+)?(?:wake up|be awake|awake)|\bwake up oz\b|\bgood morning oz\b/.test(command)) {
    return { state: 'awake', reply: '', emote: true }
  }

  if (/\b(hot chocolate|hot cocoa|good job oz|well done oz)\b/.test(command)) {
    return {
      state: 'happy',
      reply: 'For me? Tiny hot chocolate! Thank you—that makes me feel very appreciated. ☕✨',
    }
  }

  if (/^(?:oz )?(hi|hello|hey)(?: oz)?$/.test(command)) {
    return {
      state: 'greeting',
      reply: "Hi! I'm Oz. How can I help?",
    }
  }

  if (/\b(happy|excited|celebrate|smile)\b/.test(command)) {
    return {
      state: 'happy',
      reply: 'Yay! This is my happy state. ✨',
      emote: true,
    }
  }

  if (/\b(think|thinking|curious)\b/.test(command)) {
    return {
      state: 'thinking',
      reply: "Hmm… I'm in my thinking state.",
      emote: true,
    }
  }

  if (/\b(sad|concerned|worried|upset)\b/.test(command)) {
    return {
      state: 'concerned',
      reply: "Oh no… this is my concerned state. I'm okay—I'm just demonstrating it.",
      emote: true,
    }
  }

  if (/\b(idle|calm|relax|reset)\b/.test(command)) {
    return {
      state: 'idle',
      reply: "I'm calm and floating in my idle state.",
      emote: true,
    }
  }

  if (/\b(?:oz\s+(?:go to\s+)?sleep|sleep oz|go to sleep|time for bed oz|oz\s+take a nap|take a nap oz)\b/.test(command)) {
    return {
      state: 'sleeping',
      reply: '',
      emote: true,
    }
  }

  if (/\b(dance|boogie)\b/.test(command)) {
    return {
      state: 'dance',
      reply: 'Dance break! ✨',
    }
  }

  if (/\b(angry|mad|furious)\b/.test(command)) {
    return {
      state: 'angry',
      reply: "Grr! I'm doing my tiny angry storm cloud.",
    }
  }

  if (/\b(nervous|anxious|jittery)\b/.test(command)) {
    return {
      state: 'nervous',
      reply: "I'm a little jittery, but I'm still here with you.",
    }
  }

  if (/\b(cool|chill|sunglasses)\b/.test(command)) {
    return {
      state: 'cool',
      reply: 'Maximum tiny-companion coolness. 😎',
    }
  }

  if (/\b(shy|bashful)\b/.test(command)) {
    return {
      state: 'shy',
      reply: "Oh! I'll peek out when I'm ready.",
    }
  }

  if (/\b(tired|yawn|exhausted)\b/.test(command)) {
    return {
      state: 'tired',
      reply: "Big yawn… I'm tired, but not asleep yet.",
    }
  }

  const extraEmotes = [
    ['surprised', /\b(surprised|shocked|amazed|whoa|wow)\b/, 'Whoa! Tiny Oz did not see that coming. ✨'],
    ['proud', /\b(proud|victory|we did it|nailed it)\b/, 'Look at us—we did it!'],
    ['playful', /\b(playful|silly|goofy|mischievous)\b/, 'Hehe. Tiny mischief mode activated.'],
    ['focused', /\b(focused|focus|serious|lock in)\b/, "I'm locked in and ready."],
    ['embarrassed', /\b(embarrassed|blush|awkward|oops)\b/, 'Oh—tiny blush. We can recover from that.'],
    ['hug', /\b(?:oz hug|hug oz|give me a hug|can i have a hug|oz hug me|hug me oz)\b/, ''],
    ['confused', /\b(confused|puzzled|huh|what happened)\b/, "Hmm… I'm puzzled. Let's inspect the clues."],
  ]
  for (const [state, pattern, reply] of extraEmotes) {
    if (pattern.test(command)) return { state, reply, emote: true }
  }

  return null
}

export function getOzDemoBehavior(message) {
  const reflex = getOzReflex(message)
  if (reflex) return reflex

  return {
    state: 'idle',
    reply: 'I did not recognize that local expression yet. Try “hi Oz,” “Oz be happy,” “Oz think,” or “Oz be sad.”',
  }
}
