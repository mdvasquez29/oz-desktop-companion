import assert from 'node:assert/strict'
import test from 'node:test'
import { getOzDemoBehavior, getOzReflex } from './ozDemoBehavior.js'

test('a greeting uses the still non-emote presentation', () => {
  const result = getOzDemoBehavior('Hi Oz!')
  assert.equal(result.state, 'greeting')
  assert.doesNotMatch(result.reply, /Gemini brain ready/i)
})

test('thinking and concerned commands select distinct states', () => {
  assert.deepEqual({ state: getOzDemoBehavior('Oz, think about this.').state, emote: getOzDemoBehavior('Oz, think about this.').emote }, { state: 'thinking', emote: true })
  assert.deepEqual({ state: getOzDemoBehavior('Oz be sad').state, emote: getOzDemoBehavior('Oz be sad').emote }, { state: 'concerned', emote: true })
})

test('explicit happy is visual-only while a greeting remains conversational', () => {
  assert.equal(getOzReflex('Oz show me happy').emote, true)
  assert.equal(getOzReflex('Hi Oz').emote, undefined)
})

test('unknown demo requests explain the local-expression boundary', () => {
  const result = getOzDemoBehavior('Check my calendar')
  assert.equal(result.state, 'idle')
  assert.match(result.reply, /local expression/i)
})

test('unknown requests do not trigger a local reflex', () => {
  assert.equal(getOzReflex('Help me plan tomorrow'), null)
})

test('words describing emotions do not hijack a natural-language brain dump', () => {
  const brainDump = 'I am thinking about a curious illustration for a new exhibition at the gallery'
  assert.equal(getOzReflex(brainDump), null)
})

test('the five expressive body actions map to distinct states', () => {
  const cases = [
    ['Oz be angry', 'angry'],
    ['Oz looks nervous', 'nervous'],
    ['Oz be cool', 'cool'],
    ['Oz act shy', 'shy'],
    ['Oz is tired', 'tired'],
  ]
  for (const [message, state] of cases) {
    assert.equal(getOzReflex(message)?.state, state)
  }
})

test('seven additional emotes understand casual synonyms', () => {
  const cases = [
    ['whoa oz', 'surprised'], ['we did it', 'proud'], ['oz be goofy', 'playful'],
    ['lock in oz', 'focused'], ['oops awkward', 'embarrassed'], ['hug oz', 'hug'],
    ['huh what happened', 'confused'],
  ]
  for (const [message, expected] of cases) assert.equal(getOzReflex(message)?.state, expected, message)
})

test('hot chocolate is treated as positive feedback', () => {
  const result = getOzReflex('Here Oz, here is hot chocolate.')
  assert.equal(result.state, 'happy')
  assert.match(result.reply, /hot chocolate/i)
})

test('Oz sleeps only after an explicit sleep command', () => {
  assert.equal(getOzReflex('Oz sleep')?.state, 'sleeping')
  assert.equal(getOzReflex('Oz go to sleep')?.state, 'sleeping')
  assert.equal(getOzReflex('Time for bed, Oz')?.state, 'sleeping')
  assert.equal(getOzReflex('Oz take a nap')?.state, 'sleeping')
  assert.equal(getOzReflex('I am sleepy'), null)
  assert.equal(getOzReflex('Tell me about healthy sleep'), null)
})

test('wake and hug use dedicated visual-only states and loving is removed', () => {
  for (const command of ['Oz wake up', 'Wake up Oz', 'Oz be awake', 'Good morning Oz']) {
    assert.deepEqual({ state: getOzReflex(command)?.state, emote: getOzReflex(command)?.emote }, { state: 'awake', emote: true })
  }
  for (const command of ['Oz hug', 'Hug Oz', 'Give me a hug', 'Can I have a hug?', 'Oz hug me']) {
    assert.equal(getOzReflex(command)?.state, 'hug')
  }
  assert.equal(getOzReflex('Oz be loving'), null)
  assert.equal(getOzReflex('Loving mode'), null)
})
