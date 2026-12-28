const temporaryReplyStates = new Set([
  'dance', 'awake', 'hug', 'angry', 'nervous', 'cool', 'shy', 'tired',
  'surprised', 'proud', 'playful', 'focused', 'embarrassed', 'confused',
  'grounded', 'sprout', 'reflective', 'release', 'grow',

])

export function stableSpeechState(state) {
  return temporaryReplyStates.has(String(state || '')) ? 'idle' : state || 'idle'
}
