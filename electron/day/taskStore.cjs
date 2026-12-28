const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const validStatuses = new Set(['inbox', 'planned', 'in_progress', 'completed', 'skipped', 'archived'])
const validPriorities = new Set(['high', 'medium', 'low', 'none'])

class TaskStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'inbox',
        priority TEXT NOT NULL DEFAULT 'none',
        due_date TEXT,
        due_time TEXT,
        reminder_at TEXT,
        project_id TEXT,
        routine_id TEXT,
        estimated_minutes INTEGER,
        recurrence TEXT,
        carried_forward INTEGER NOT NULL DEFAULT 0,
        carry_count INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        reminder_status TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE INDEX IF NOT EXISTS tasks_due_reminders
        ON tasks(reminder_status, reminder_at);

      CREATE TABLE IF NOT EXISTS reminder_history (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        action TEXT NOT NULL,
        previous_reminder_at TEXT,
        next_reminder_at TEXT,
        changed_at TEXT NOT NULL,
        FOREIGN KEY(task_id) REFERENCES tasks(id)
      );
    `)
    const columns = new Set(this.database.prepare('PRAGMA table_info(tasks)').all().map((column) => column.name))
    if (!columns.has('sort_order')) this.database.exec('ALTER TABLE tasks ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
  }

  close() {
    this.database.close()
  }

  create(input) {
    const now = new Date().toISOString()
    const title = String(input.title || '').trim().slice(0, 300)
    if (!title) throw new Error('A task needs a title.')
    const nextOrder = Number(this.database.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS value FROM tasks WHERE archived = 0 AND due_date IS ?').get(input.dueDate || null).value)
    const task = {
      id: randomUUID(),
      title,
      description: String(input.description || '').trim().slice(0, 2000) || null,
      status: validStatuses.has(input.status) ? input.status : input.dueDate ? 'planned' : 'inbox',
      priority: validPriorities.has(input.priority) ? input.priority : 'none',
      due_date: input.dueDate || null,
      due_time: input.dueTime || null,
      reminder_at: input.reminderAt || null,
      project_id: input.projectId || null,
      routine_id: input.routineId || null,
      estimated_minutes: Number.isFinite(input.estimatedMinutes) ? input.estimatedMinutes : null,
      recurrence: input.recurrence || null,
      carried_forward: 0,
      carry_count: 0,
      archived: 0,
      reminder_status: input.reminderAt ? 'scheduled' : 'none',
      created_at: now,
      updated_at: now,
      completed_at: null,
      sort_order: nextOrder,
    }
    this.database
      .prepare(`
        INSERT INTO tasks (
          id, title, description, status, priority, due_date, due_time, reminder_at,
          project_id, routine_id, estimated_minutes, recurrence, carried_forward,
          carry_count, archived, reminder_status, created_at, updated_at, completed_at, sort_order
        ) VALUES (
          @id, @title, @description, @status, @priority, @due_date, @due_time, @reminder_at,
          @project_id, @routine_id, @estimated_minutes, @recurrence, @carried_forward,
          @carry_count, @archived, @reminder_status, @created_at, @updated_at, @completed_at, @sort_order
        )
      `)
      .run(task)
    return task
  }

  list(view = 'today', now = new Date()) {
    const today = new Date(now)
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const nextDay = new Date(today)
    nextDay.setDate(nextDay.getDate() + 1)
    const tomorrow = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`
    const clauses = {
      today: "archived = 0 AND status NOT IN ('completed', 'skipped', 'archived') AND (due_date = ? OR due_date < ?)",
      upcoming: "archived = 0 AND status NOT IN ('completed', 'skipped', 'archived') AND due_date = ?",
      reminders: "archived = 0 AND status NOT IN ('completed', 'skipped', 'archived') AND reminder_at IS NOT NULL AND reminder_status IN ('scheduled', 'delivered')",
      inbox: "archived = 0 AND status = 'inbox'",
      completed: "archived = 0 AND status = 'completed'",
      tasks: "archived = 0 AND status NOT IN ('completed', 'skipped', 'archived')",
      all: 'archived = 0',
    }
    const clause = clauses[view] || clauses.today
    const parameters =
      view === 'today' ? [localDate, localDate] : view === 'upcoming' ? [tomorrow] : []
    if (view === 'completed') this.archiveExpiredCompleted(now)
    return this.database
      .prepare(`
        SELECT * FROM tasks WHERE ${clause}
        ORDER BY
          due_date IS NULL, due_date, sort_order,
          CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END,
          due_time IS NULL, due_time, created_at
      `)
      .all(...parameters)
  }

  archiveExpiredCompleted(now = new Date(), retentionDays = 7) {
    const cutoff = new Date(now)
    cutoff.setDate(cutoff.getDate() - Math.max(1, Number(retentionDays) || 7))
    const result = this.database.prepare("UPDATE tasks SET archived=1, status='archived', updated_at=? WHERE archived=0 AND status='completed' AND completed_at < ?")
      .run(now.toISOString(), cutoff.toISOString())
    return Number(result.changes) || 0
  }

  get(id) {
    return this.database.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  }

  findByTitle(query) {
    const clean = String(query || '').trim().replace(/[.!?]+$/, '')
    if (!clean) return []
    return this.database
      .prepare(`
        SELECT * FROM tasks
        WHERE archived = 0 AND (lower(title) = lower(?) OR lower(title) LIKE lower(?))
        ORDER BY CASE WHEN lower(title) = lower(?) THEN 0 ELSE 1 END, updated_at DESC
        LIMIT 5
      `)
      .all(clean, `%${clean}%`, clean)
  }

  complete(id) {
    const now = new Date().toISOString()
    this.database
      .prepare(`
        UPDATE tasks SET status = 'completed', completed_at = ?, updated_at = ?,
          reminder_status = CASE WHEN reminder_status = 'scheduled' THEN 'cancelled' ELSE reminder_status END
        WHERE id = ? AND archived = 0
      `)
      .run(now, now, id)
    return this.get(id)
  }

  schedule(id, dueDate) {
    const task = this.get(id)
    if (!task || task.archived) return null
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dueDate || '')) ? String(dueDate) : null
    const nextOrder = Number(this.database.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS value FROM tasks WHERE archived = 0 AND due_date IS ? AND id != ?').get(date, id).value)
    const status = task.status === 'inbox' && date ? 'planned' : task.status === 'planned' && !date ? 'inbox' : task.status
    this.database.prepare('UPDATE tasks SET due_date=?, status=?, sort_order=?, updated_at=? WHERE id=?')
      .run(date, status, nextOrder, new Date().toISOString(), id)
    return this.get(id)
  }

  reorder(id, direction) {
    const task = this.get(id)
    if (!task || task.archived || !['up', 'down'].includes(direction)) return null
    const comparator = direction === 'up' ? '<' : '>'
    const ordering = direction === 'up' ? 'DESC' : 'ASC'
    const neighbor = this.database.prepare(`SELECT * FROM tasks WHERE archived=0 AND status NOT IN ('completed','skipped','archived') AND due_date IS ? AND sort_order ${comparator} ? ORDER BY sort_order ${ordering} LIMIT 1`).get(task.due_date, task.sort_order)
    if (!neighbor) return task
    const now = new Date().toISOString()
    this.database.exec('BEGIN')
    try {
      this.database.prepare('UPDATE tasks SET sort_order=?, updated_at=? WHERE id=?').run(neighbor.sort_order, now, task.id)
      this.database.prepare('UPDATE tasks SET sort_order=?, updated_at=? WHERE id=?').run(task.sort_order, now, neighbor.id)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
    return this.get(id)
  }

  archive(id) {
    const now = new Date().toISOString()
    this.database
      .prepare(`
        UPDATE tasks SET archived = 1, status = 'archived', reminder_status = 'cancelled', updated_at = ?
        WHERE id = ?
      `)
      .run(now, id)
    return this.get(id)
  }

  delete(id) {
    const task = this.get(id)
    if (!task) return null
    this.database.exec('BEGIN')
    try {
      this.database.prepare('DELETE FROM reminder_history WHERE task_id = ?').run(id)
      this.database.prepare('DELETE FROM tasks WHERE id = ?').run(id)
      this.database.exec('COMMIT')
      return task
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  dueReminders(now = new Date()) {
    return this.database
      .prepare(`
        SELECT * FROM tasks
        WHERE archived = 0 AND reminder_status = 'scheduled' AND reminder_at <= ?
          AND status NOT IN ('completed', 'skipped', 'archived')
        ORDER BY reminder_at
      `)
      .all(now.toISOString())
  }

  markReminderDelivered(id) {
    const task = this.get(id)
    if (!task) return null
    const now = new Date().toISOString()
    this.database.exec('BEGIN')
    try {
      this.database
        .prepare("UPDATE tasks SET reminder_status = 'delivered', updated_at = ? WHERE id = ?")
        .run(now, id)
      this.database
        .prepare(`
          INSERT INTO reminder_history
            (id, task_id, action, previous_reminder_at, next_reminder_at, changed_at)
          VALUES (?, ?, 'delivered', ?, NULL, ?)
        `)
        .run(randomUUID(), id, task.reminder_at, now)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
    return this.get(id)
  }

  snooze(id, minutes) {
    const task = this.get(id)
    if (!task) return null
    const next = new Date(Date.now() + minutes * 60_000).toISOString()
    const now = new Date().toISOString()
    this.database
      .prepare(`
        INSERT INTO reminder_history
          (id, task_id, action, previous_reminder_at, next_reminder_at, changed_at)
        VALUES (?, ?, 'snoozed', ?, ?, ?)
      `)
      .run(randomUUID(), id, task.reminder_at, next, now)
    this.database
      .prepare("UPDATE tasks SET reminder_at = ?, reminder_status = 'scheduled', updated_at = ? WHERE id = ?")
      .run(next, now, id)
    return this.get(id)
  }

  cancelReminder(id) {
    this.database
      .prepare("UPDATE tasks SET reminder_status = 'cancelled', updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id)
    return this.get(id)
  }
}

module.exports = { TaskStore }
