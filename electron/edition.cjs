const oz = Object.freeze({
  id: 'oz',
  name: 'Oz',
  shortName: 'Oz',
  trayIcon: ['dist', 'oz', 'idle.png'],
  wanderLabel: 'Let Oz Wander',
  walksWhileSpeaking: false,
  movementSpeed: 0.72,
})
function resolveEdition() { return oz }
function companionIdentityInstruction(edition = oz) {
  return 'You are ' + edition.name + ', a small friendly desktop AI companion.'
}
module.exports = { resolveEdition, companionIdentityInstruction }
