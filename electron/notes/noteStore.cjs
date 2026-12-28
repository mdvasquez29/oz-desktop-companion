const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

class NoteStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS notes_updated_at ON notes(updated_at DESC);
    `)
  }

  close() { this.database.close() }

  list() {
    return this.database.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all()
  }

  create(input = {}) {
    const title = String(input.title || '').trim().slice(0, 200)
    const body = String(input.body || '').trim().slice(0, 12000)
    if (!title && !body) throw new Error('A note needs some text.')
    const now = new Date().toISOString()
    const note = { id: randomUUID(), title: title || body.slice(0, 60), body, created_at: now, updated_at: now }
    this.database.prepare('INSERT INTO notes (id,title,body,created_at,updated_at) VALUES (@id,@title,@body,@created_at,@updated_at)').run(note)
    return note
  }

  update(id, input = {}) {
    const existing = this.database.prepare('SELECT * FROM notes WHERE id=?').get(id)
    if (!existing) return null
    const title = String(input.title ?? existing.title).trim().slice(0, 200)
    const body = String(input.body ?? existing.body).trim().slice(0, 12000)
    if (!title && !body) throw new Error('A note needs some text.')
    this.database.prepare('UPDATE notes SET title=?, body=?, updated_at=? WHERE id=?').run(title || body.slice(0, 60), body, new Date().toISOString(), id)
    return this.database.prepare('SELECT * FROM notes WHERE id=?').get(id)
  }

  delete(id) {
    const note = this.database.prepare('SELECT * FROM notes WHERE id=?').get(id)
    if (!note) return null
    this.database.prepare('DELETE FROM notes WHERE id=?').run(id)
    return note
  }
}

module.exports = { NoteStore }
