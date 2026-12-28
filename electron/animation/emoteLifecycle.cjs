function clampPosition(position, windowSize, displayBounds) {
  return {
    x: Math.round(Math.min(Math.max(position.x, displayBounds.x), displayBounds.x + displayBounds.width - windowSize.width)),
    y: Math.round(Math.min(Math.max(position.y, displayBounds.y), displayBounds.y + displayBounds.height - windowSize.height)),
  }
}

function anchoredResizeBounds(oldBounds, nextSize, displayBounds) {
  const centerX = oldBounds.x + oldBounds.width / 2
  const bottom = oldBounds.y + oldBounds.height
  const position = clampPosition({
    x: Math.round(centerX - nextSize.width / 2),
    y: Math.round(bottom - nextSize.height),
  }, nextSize, displayBounds)
  return { ...position, width: nextSize.width, height: nextSize.height }
}

function stableRestoreState(state) {
  if (!state || ['thinking', 'reminder', 'awake'].includes(state.state)) return { state: 'idle', message: '', userMessage: '' }
  return { ...state }
}

module.exports = { anchoredResizeBounds, clampPosition, stableRestoreState }
