const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

function normalizePhrase(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[“”‘’"']/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

class LanguageStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS language_aliases (
        id TEXT PRIMARY KEY,
        phrase TEXT NOT NULL UNIQUE,
        replacement TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        use_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS language_examples (
        id TEXT PRIMARY KEY,
        normalized_text TEXT NOT NULL,
        intent TEXT NOT NULL,
        use_count INTEGER NOT NULL DEFAULT 1,
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        UNIQUE(normalized_text, intent)
      );

      CREATE TABLE IF NOT EXISTS edit_corrections (
        id TEXT PRIMARY KEY,
        context TEXT NOT NULL,
        original_text TEXT NOT NULL,
        edited_text TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS response_rules (
        id TEXT PRIMARY KEY,
        trigger TEXT NOT NULL UNIQUE,
        response TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        use_count INTEGER NOT NULL DEFAULT 0
      );
    `)
  }

  close() {
    this.database.close()
  }

  learnAlias(phrase, replacement) {
    const cleanPhrase = normalizePhrase(phrase).slice(0, 80)
    const cleanReplacement = normalizePhrase(replacement).slice(0, 80)
    if (cleanPhrase.length < 2 || cleanReplacement.length < 2) {
      throw new Error('Both learned phrases need at least two characters.')
    }
    if (cleanPhrase === cleanReplacement) throw new Error('Those phrases already mean the same thing.')
    const now = new Date().toISOString()
    const existing = this.database.prepare('SELECT * FROM language_aliases WHERE phrase = ?').get(cleanPhrase)
    if (existing) {
      this.database
        .prepare('UPDATE language_aliases SET replacement = ?, updated_at = ? WHERE id = ?')
        .run(cleanReplacement, now, existing.id)
      return this.database.prepare('SELECT * FROM language_aliases WHERE id = ?').get(existing.id)
    }
    const alias = {
      id: randomUUID(),
      phrase: cleanPhrase,
      replacement: cleanReplacement,
      created_at: now,
      updated_at: now,
      use_count: 0,
    }
    this.database
      .prepare(`
        INSERT INTO language_aliases
          (id, phrase, replacement, created_at, updated_at, use_count)
        VALUES (@id, @phrase, @replacement, @created_at, @updated_at, @use_count)
      `)
      .run(alias)
    return alias
  }

  listAliases() {
    return this.database
      .prepare('SELECT * FROM language_aliases ORDER BY updated_at DESC')
      .all()
  }

  forgetAlias(query) {
    const clean = normalizePhrase(query)
    const alias = this.database
      .prepare(`
        SELECT * FROM language_aliases
        WHERE phrase = ? OR phrase LIKE ? OR replacement LIKE ?
        ORDER BY updated_at DESC LIMIT 1
      `)
      .get(clean, `%${clean}%`, `%${clean}%`)
    if (!alias) return null
    this.database.prepare('DELETE FROM language_aliases WHERE id = ?').run(alias.id)
    return alias
  }

  applyAliases(message) {
    let output = String(message || '')
    const used = []
    for (const alias of this.listAliases().sort((left, right) => right.phrase.length - left.phrase.length)) {
      const escaped = alias.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const pattern = new RegExp(`\\b${escaped}\\b`, 'gi')
      if (!pattern.test(output)) continue
      output = output.replace(pattern, alias.replacement)
      used.push(alias.id)
      this.database
        .prepare('UPDATE language_aliases SET use_count = use_count + 1 WHERE id = ?')
        .run(alias.id)
    }
    return { message: output, used }
  }

  recordExample(message, intent) {
    const normalizedText = normalizePhrase(message).slice(0, 500)
    if (!normalizedText || !intent) return
    const now = new Date().toISOString()
    const existing = this.database
      .prepare('SELECT id FROM language_examples WHERE normalized_text = ? AND intent = ?')
      .get(normalizedText, intent)
    if (existing) {
      this.database
        .prepare('UPDATE language_examples SET use_count = use_count + 1, last_seen_at = ? WHERE id = ?')
        .run(now, existing.id)
      return
    }
    this.database
      .prepare(`
        INSERT INTO language_examples
          (id, normalized_text, intent, use_count, first_seen_at, last_seen_at)
        VALUES (?, ?, ?, 1, ?, ?)
      `)
      .run(randomUUID(), normalizedText, intent, now, now)
  }

  learnResponse(trigger, response) {
    const cleanTrigger = normalizePhrase(trigger).slice(0, 160)
    const cleanResponse = String(response || '').trim().slice(0, 1000)
    if (cleanTrigger.length < 2 || cleanResponse.length < 1) throw new Error('That lesson needs both a phrase and a response.')
    const now = new Date().toISOString()
    const existing = this.database.prepare('SELECT id FROM response_rules WHERE trigger = ?').get(cleanTrigger)
    if (existing) {
      this.database.prepare('UPDATE response_rules SET response = ?, updated_at = ? WHERE id = ?').run(cleanResponse, now, existing.id)
      return this.database.prepare('SELECT * FROM response_rules WHERE id = ?').get(existing.id)
    }
    const rule = { id: randomUUID(), trigger: cleanTrigger, response: cleanResponse, created_at: now, updated_at: now, use_count: 0 }
    this.database.prepare(`
      INSERT INTO response_rules (id, trigger, response, created_at, updated_at, use_count)
      VALUES (@id, @trigger, @response, @created_at, @updated_at, @use_count)
    `).run(rule)
    return rule
  }

  listResponses() {
    return this.database.prepare('SELECT * FROM response_rules ORDER BY updated_at DESC').all()
  }

  findResponse(message) {
    const trigger = normalizePhrase(message)
    const rule = this.database.prepare('SELECT * FROM response_rules WHERE trigger = ?').get(trigger)
    if (!rule) return null
    this.database.prepare('UPDATE response_rules SET use_count = use_count + 1 WHERE id = ?').run(rule.id)
    return { ...rule, use_count: rule.use_count + 1 }
  }

  forgetResponse(trigger) {
    const clean = normalizePhrase(trigger)
    const rule = this.database.prepare('SELECT * FROM response_rules WHERE trigger = ?').get(clean)
    if (!rule) return null
    this.database.prepare('DELETE FROM response_rules WHERE id = ?').run(rule.id)
    return rule
  }

  recordCorrection({ context = 'general', originalText, editedText }) {
    const original = String(originalText || '').trim().slice(0, 8000)
    const edited = String(editedText || '').trim().slice(0, 8000)
    if (!original || !edited || original === edited) return null
    const correction = {
      id: randomUUID(),
      context: String(context).slice(0, 80),
      original_text: original,
      edited_text: edited,
      created_at: new Date().toISOString(),
    }
    this.database
      .prepare(`
        INSERT INTO edit_corrections (id, context, original_text, edited_text, created_at)
        VALUES (@id, @context, @original_text, @edited_text, @created_at)
      `)
      .run(correction)
    return correction
  }
}

module.exports = { LanguageStore, normalizePhrase }
