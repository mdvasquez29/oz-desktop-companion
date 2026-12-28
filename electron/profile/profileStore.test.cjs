const assert = require('node:assert/strict')
const test = require('node:test')
const { ProfileStore, answerProfileRequest } = require('./profileStore.cjs')

test('explicit profile facts remain structured and update in place', () => {
  const store = new ProfileStore(':memory:')
  answerProfileRequest('My name is Alex.', store)
  answerProfileRequest('My email tone is warm and concise.', store)
  answerProfileRequest('My email tone is friendly but direct.', store)

  const facts = store.list()
  assert.equal(facts.length, 2)
  assert.equal(facts.find((fact) => fact.fact_key === 'name').fact_value, 'Alex')
  assert.equal(facts.find((fact) => fact.fact_key === 'name').canonical, 1)
  assert.equal(
    facts.find((fact) => fact.fact_key === 'email tone').fact_value,
    'friendly but direct',
  )
  store.close()
})

test('canonical name queries work naturally and onboarding text does not contaminate the name', () => {
  const store = new ProfileStore(':memory:')
  answerProfileRequest('My name is Alex. I work as an illustrator.', store)

  for (const question of ["What's my name?", 'Who am I?', 'What do you call me?', 'Do you remember my name?']) {
    const answer = answerProfileRequest(question, store)
    assert.equal(answer.handled, true)
    assert.match(answer.reply, /Alex/)
    assert.equal(answer.profileFactIds.length, 1)
  }
  assert.equal(store.getCanonical('name').fact_value, 'Alex')
  store.close()
})

test('personality typology is stored without assuming the user name', () => {
  const store = new ProfileStore(':memory:')
  answerProfileRequest('I am an ISFJ 2w1 sp/so.', store)
  const facts = store.list()
  assert.equal(facts[0].fact_key, 'personality typology')
  assert.match(facts[0].fact_value, /ISFJ 2w1 sp\/so/i)
  assert.equal(facts.some((fact) => fact.fact_key === 'name'), false)
  store.close()
})
