function stripOzAddress(value) {
  return String(value || '')
    .trim()
    .replace(/^(?:hey\s+)?oz\b\s*[,;:—-]?\s*/i, '')
    .trim()
}

module.exports = { stripOzAddress }
