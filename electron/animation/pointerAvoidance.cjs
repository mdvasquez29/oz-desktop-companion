const DEFAULT_POINTER_AVOIDANCE = Object.freeze({
  enterRadius: 140,
  exitRadius: 190,
  targetDistance: 230,
  cooldownMs: 900,
})

function pointerDistance(cursor, bounds) {
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  return Math.hypot(center.x - cursor.x, center.y - cursor.y)
}

function clampCandidate(candidate, bounds, workArea, margin = 14) {
  const minX = workArea.x + margin
  const minY = workArea.y + margin
  const maxX = Math.max(minX, workArea.x + workArea.width - bounds.width - margin)
  const maxY = Math.max(minY, workArea.y + workArea.height - bounds.height - margin)
  return {
    x: Math.round(Math.min(Math.max(candidate.x, minX), maxX)),
    y: Math.round(Math.min(Math.max(candidate.y, minY), maxY)),
  }
}

function chooseEscapeDestination({ cursor, bounds, workArea, targetDistance = 230, bias = 1 }) {
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  const dx = centerX - cursor.x
  const dy = centerY - cursor.y
  const baseAngle = dx || dy ? Math.atan2(dy, dx) : bias > 0 ? Math.PI / 4 : -Math.PI / 4
  const angles = [baseAngle, baseAngle + bias * Math.PI / 3, baseAngle - bias * Math.PI / 3]
  const candidates = angles.map((angle) => clampCandidate({
    x: bounds.x + Math.cos(angle) * targetDistance,
    y: bounds.y + Math.sin(angle) * targetDistance,
  }, bounds, workArea))
  return candidates.sort((left, right) => {
    const leftDistance = Math.hypot(left.x + bounds.width / 2 - cursor.x, left.y + bounds.height / 2 - cursor.y)
    const rightDistance = Math.hypot(right.x + bounds.width / 2 - cursor.x, right.y + bounds.height / 2 - cursor.y)
    return rightDistance - leftDistance
  })[0]
}

function updateAvoidanceLatch({ armed, cooldownUntil, distance, now, config = DEFAULT_POINTER_AVOIDANCE }) {
  if (!armed && distance >= config.exitRadius && now >= cooldownUntil) return { armed: true, trigger: false }
  if (armed && distance <= config.enterRadius && now >= cooldownUntil) return { armed: false, trigger: true }
  return { armed, trigger: false }
}

function movementSuppressionReason({ dragging, activeEmote, state, hasMessage, now, movementPausedUntil, manualDragPauseUntil, destinationPauseUntil }) {
  if (dragging) return 'dragging'
  if (['reminder'].includes(state)) return 'urgent_visible_event'
  if (state === 'awake') return 'wake_transition'
  if (activeEmote) return 'temporary_emote'
  if (state === 'sleeping') return 'sleeping'
  if (state === 'thinking') return 'thinking'
  if (hasMessage) return 'visible_message'
  if (now < movementPausedUntil || now < manualDragPauseUntil || now < destinationPauseUntil) return 'cooldown'
  return null
}

module.exports = { DEFAULT_POINTER_AVOIDANCE, chooseEscapeDestination, movementSuppressionReason, pointerDistance, updateAvoidanceLatch }
