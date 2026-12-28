const test = require('node:test')
const assert = require('node:assert/strict')
const { resolveEdition, companionIdentityInstruction } = require('./edition.cjs')

test('presentation configuration is fixed and separate from storage', () => {
  const oz = resolveEdition()
  assert.equal(oz.id, 'oz')
  assert.ok(!('userDataFolder' in oz))
  assert.match(companionIdentityInstruction(oz), /Oz/)
})
