const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const categories = new Set(['profile', 'preference', 'project', 'people', 'commitment'])

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function words(value) {
  return new Set(normalize(value).split(' ').filter((word) => word.length > 2))
}

function inferCategory(content) {
  const text = normalize(content)
  if (/\b(prefer|preference|like|love|hate|tone|style)\b/.test(text)) return 'preference'
  if (/\b(project|oz|level|phase|milestone|build|feature)\b/.test(text)) return 'project'
  if (/\b(person|friend|family|coworker|professor|client|manager)\b/.test(text)) return 'people'
  if (/\b(need to|must|due|deadline|appointment|tomorrow|today)\b/.test(text)) return 'commitment'
  return 'profile'
}

function inferSubject(content, category) {
  const project = String(content).match(/^(.{1,80}?) is (?:now )?(?:on|in) (?:level|phase)\b/i)
  if (project) return project[1]
  if (category === 'preference') return 'Communication preferences'
  return normalize(content).split(' ').slice(0, 8).join(' ') || category
}

class MemoryStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        subject TEXT NOT NULL,
        content TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'explicit_user',
        importance INTEGER NOT NULL DEFAULT 3,
        permanence TEXT NOT NULL DEFAULT 'permanent',
        expires_at TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS memories_active_subject
        ON memories(status, category, subject);

      CREATE TABLE IF NOT EXISTS memory_history (
        id TEXT PRIMARY KEY,
        memory_id TEXT NOT NULL,
        action TEXT NOT NULL,
        previous_content TEXT,
        changed_at TEXT NOT NULL,
        FOREIGN KEY(memory_id) REFERENCES memories(id)
      );
    `)
  }

  close() {
    this.database.close()
  }

  remember(content, options = {}) {
    const cleanContent = String(content || '').trim().slice(0, 4000)
    if (!cleanContent) throw new Error('Memory content cannot be empty.')

    const category = categories.has(options.category) ? options.category : inferCategory(cleanContent)
    const subject = String(options.subject || inferSubject(cleanContent, category)).trim().slice(0, 160)
    const now = new Date().toISOString()
    const existing = this.database
      .prepare(`
        SELECT * FROM memories
        WHERE status = 'active' AND category = ? AND lower(subject) = lower(?)
        ORDER BY updated_at DESC LIMIT 1
      `)
      .get(category, subject)

    if (existing && normalize(existing.content) === normalize(cleanContent)) {
      return { memory: existing, action: 'unchanged' }
    }

    if (existing) {
      this.database
        .prepare(`
          INSERT INTO memory_history
            (id, memory_id, action, previous_content, changed_at)
          VALUES (?, ?, 'updated', ?, ?)
        `)
        .run(randomUUID(), existing.id, existing.content, now)
      this.database
        .prepare('UPDATE memories SET content = ?, updated_at = ? WHERE id = ?')
        .run(cleanContent, now, existing.id)
      return {
        memory: this.database.prepare('SELECT * FROM memories WHERE id = ?').get(existing.id),
        action: 'updated',
      }
    }

    const memory = {
      id: randomUUID(),
      category,
      subject,
      content: cleanContent,
      source: 'explicit_user',
      importance: Math.min(5, Math.max(1, Number(options.importance) || 3)),
      permanence: options.permanence === 'temporary' ? 'temporary' : 'permanent',
      expires_at: options.expiresAt || null,
      status: 'active',
      created_at: now,
      updated_at: now,
    }
    this.database
      .prepare(`
        INSERT INTO memories
          (id, category, subject, content, source, importance, permanence, expires_at, status, created_at, updated_at)
        VALUES
          (@id, @category, @subject, @content, @source, @importance, @permanence, @expires_at, @status, @created_at, @updated_at)
      `)
      .run(memory)
    return { memory, action: 'created' }
  }

  search(query, limit = 5) {
    const queryWords = words(query)
    const rows = this.database
      .prepare(`
        SELECT * FROM memories
        WHERE status = 'active'
          AND (expires_at IS NULL OR expires_at > ?)
        ORDER BY importance DESC, updated_at DESC
        LIMIT 200
      `)
      .all(new Date().toISOString())

    return rows
      .map((memory) => {
        const memoryWords = words(`${memory.subject} ${memory.content} ${memory.category}`)
        let overlap = 0
        for (const word of queryWords) if (memoryWords.has(word)) overlap += 1
        const exactSubject = normalize(query).includes(normalize(memory.subject)) ? 4 : 0
        return { ...memory, relevance: overlap + exactSubject }
      })
      .filter((memory) => memory.relevance > 0)
      .sort((left, right) => right.relevance - left.relevance || right.importance - left.importance)
      .slice(0, Math.min(10, Math.max(1, limit)))
  }

  listCategory(category, limit = 50) {
    return this.database.prepare("SELECT * FROM memories WHERE status='active' AND category=? ORDER BY updated_at DESC LIMIT ?").all(String(category), Math.max(1, Math.min(100, Number(limit) || 50)))
  }

  archive(query) {
    const match = this.search(query, 1)[0]
    if (!match) return null
    const now = new Date().toISOString()
    this.database
      .prepare(`
        INSERT INTO memory_history (id, memory_id, action, previous_content, changed_at)
        VALUES (?, ?, 'archived', ?, ?)
      `)
      .run(randomUUID(), match.id, match.content, now)
    this.database
      .prepare("UPDATE memories SET status = 'archived', updated_at = ? WHERE id = ?")
      .run(now, match.id)
    return match
  }
}

module.exports = { MemoryStore, inferCategory, inferSubject }
