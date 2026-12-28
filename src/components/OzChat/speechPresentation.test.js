import assert from 'node:assert/strict'
import test from 'node:test'
import { stableSpeechState } from './speechPresentation.js'

test('informational replies do not inherit temporary emote lifetimes', () => {
  for (const state of ['hug', 'focused', 'grow']) {
    assert.equal(stableSpeechState(state), 'idle')
  }
  assert.equal(stableSpeechState('happy'), 'happy')
  assert.equal(stableSpeechState('concerned'), 'concerned')
})
