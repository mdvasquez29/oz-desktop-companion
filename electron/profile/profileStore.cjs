const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const allowedSections = new Set(['identity', 'communication', 'work', 'life', 'preferences'])

class ProfileStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS profile_facts (
        id TEXT PRIMARY KEY,
        section TEXT NOT NULL,
        fact_key TEXT NOT NULL,
        fact_value TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'explicit_user',
        canonical INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(section, fact_key)
      );

      CREATE TABLE IF NOT EXISTS profile_history (
        id TEXT PRIMARY KEY,
        profile_fact_id TEXT NOT NULL,
        previous_value TEXT,
        changed_at TEXT NOT NULL
      );
    `)
    const columns = this.database.prepare('PRAGMA table_info(profile_facts)').all()
    if (!columns.some((column) => column.name === 'canonical')) {
      this.database.exec('ALTER TABLE profile_facts ADD COLUMN canonical INTEGER NOT NULL DEFAULT 0')
    }
  }

  close() {
    this.database.close()
  }

  set(section, key, value, options = {}) {
    const cleanSection = allowedSections.has(section) ? section : 'life'
    const cleanKey = String(key || '').trim().toLowerCase().slice(0, 80)
    const cleanValue = String(value || '').trim().slice(0, 1000)
    if (!cleanKey || !cleanValue) throw new Error('Profile facts need a key and value.')
    const now = new Date().toISOString()
    const canonical = options.canonical || (cleanSection === 'identity' && ['name', 'full name', 'preferred name'].includes(cleanKey)) ? 1 : 0
    const existing = this.database
      .prepare('SELECT * FROM profile_facts WHERE section = ? AND fact_key = ?')
      .get(cleanSection, cleanKey)
    if (existing) {
      if (existing.fact_value !== cleanValue) {
        this.database
          .prepare(`
            INSERT INTO profile_history (id, profile_fact_id, previous_value, changed_at)
            VALUES (?, ?, ?, ?)
          `)
          .run(randomUUID(), existing.id, existing.fact_value, now)
        this.database
          .prepare('UPDATE profile_facts SET fact_value = ?, canonical = ?, updated_at = ? WHERE id = ?')
          .run(cleanValue, canonical, now, existing.id)
      }
      return this.database.prepare('SELECT * FROM profile_facts WHERE id = ?').get(existing.id)
    }
    const fact = {
      id: randomUUID(),
      section: cleanSection,
      fact_key: cleanKey,
      fact_value: cleanValue,
      source: 'explicit_user',
      canonical,
      created_at: now,
      updated_at: now,
    }
    this.database
      .prepare(`
        INSERT INTO profile_facts
          (id, section, fact_key, fact_value, source, canonical, created_at, updated_at)
        VALUES (@id, @section, @fact_key, @fact_value, @source, @canonical, @created_at, @updated_at)
      `)
      .run(fact)
    return fact
  }

  list() {
    return this.database.prepare('SELECT * FROM profile_facts ORDER BY section, fact_key').all()
  }

  getCanonical(key) {
    const clean = String(key || '').trim().toLowerCase()
    return this.database
      .prepare('SELECT * FROM profile_facts WHERE fact_key = ? AND canonical = 1 ORDER BY updated_at DESC LIMIT 1')
      .get(clean)
  }

  remove(key) {
    const clean = String(key || '').trim().toLowerCase()
    const fact = this.database
      .prepare('SELECT * FROM profile_facts WHERE fact_key = ? OR fact_key LIKE ? LIMIT 1')
      .get(clean, `%${clean}%`)
    if (!fact) return null
    this.database.prepare('DELETE FROM profile_facts WHERE id = ?').run(fact.id)
    return fact
  }
}

function answerProfileRequest(message, profileStore) {
  if (/\b(?:tell oz about me|start (?:my )?onboarding|set up my profile)\b/i.test(message)) {
    return {
      handled: true,
      source: 'local_profile',
      reply:
        'I’d love to learn about you. Start with any of these:\n• My name is…\n• I work as…\n• My email tone is…\n• My personality type is…\n• I prefer…\n\nYou control what I keep, and you can ask “What do you know about me?” anytime.',
    }
  }

  const nameQuestion = /\b(?:what(?:'s| is) my (?:full )?name|who am i|what do you call me|do you remember my name)\b/i
  if (nameQuestion.test(message)) {
    const name =
      profileStore.getCanonical('preferred name') ||
      profileStore.getCanonical('name') ||
      profileStore.getCanonical('full name')
    return {
      handled: true,
      source: 'local_profile',
      reply: name
        ? /who am i/i.test(message) ? `You're ${name.fact_value}.` : `Your name is ${name.fact_value}.`
        : "You haven't taught me your name yet. You can say “My name is…”",
      profileFactIds: name ? [name.id] : [],
    }
  }

  const patterns = [
    {
      pattern: /^(?:my name is|call me)\s+(.+?)(?=\s+(?:i work|my email|i prefer|i am an?\s+[ei][ns][tf][jp])\b|[.!?]|$)/i,
      section: 'identity',
      key: 'name',
      canonical: true,
    },
    { pattern: /^i live in\s+(.+?)[.!]?$/i, section: 'life', key: 'location' },
    { pattern: /^i work as\s+(?:an?\s+)?(.+?)[.!]?$/i, section: 'work', key: 'role' },
    { pattern: /^my email tone is\s+(.+?)[.!]?$/i, section: 'communication', key: 'email tone' },
    {
      pattern: /^(?:i am|my personality type is)\s+(?:an?\s+)?((?:[ei][ns][tf][jp])(?:\s+[\w/ -]+)?)[.!]?$/i,
      section: 'identity',
      key: 'personality typology',
    },
    { pattern: /^my mbti is\s+(.+?)[.!]?$/i, section: 'identity', key: 'mbti' },
    { pattern: /^my enneagram is\s+(.+?)[.!]?$/i, section: 'identity', key: 'enneagram' },
    { pattern: /^i prefer\s+(.+?)[.!]?$/i, section: 'preferences', key: 'general preference' },
  ]
  for (const candidate of patterns) {
    const value = String(message).match(candidate.pattern)?.[1]
    if (!value) continue
    const fact = profileStore.set(candidate.section, candidate.key, value, { canonical: candidate.canonical })
    return {
      handled: true,
      source: 'local_profile',
      reply: `I saved that under ${fact.section} → ${fact.fact_key}.`,
    }
  }

  if (/\b(?:what do you know about me|show my profile)\b/i.test(message)) {
    const facts = profileStore.list()
    return {
      handled: true,
      source: 'local_profile',
      reply: facts.length
        ? `Here is what you explicitly taught me:\n${facts.map((fact) => `• ${fact.fact_key}: ${fact.fact_value}`).join('\n')}`
        : "You haven't added anything to your structured profile yet.",
    }
  }
  return { handled: false }
}

module.exports = { ProfileStore, answerProfileRequest }
