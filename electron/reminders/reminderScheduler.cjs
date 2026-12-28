const { Notification } = require('electron')

class ReminderScheduler {
  constructor({ taskStore, onReminder, onOpen, showNative = true }) {
    this.taskStore = taskStore
    this.onReminder = onReminder
    this.onOpen = onOpen
    this.showNative = showNative
    this.timer = null
  }

  start() {
    this.stop()
    this.check()
    this.timer = setInterval(() => this.check(), 15_000)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  check(now = new Date()) {
    const due = this.taskStore.dueReminders(now)
    for (const task of due) this.deliver(task, now)
    return due
  }

  deliver(task, now = new Date()) {
    const scheduled = new Date(task.reminder_at)
    const minutesLate = Math.max(0, Math.round((now.getTime() - scheduled.getTime()) / 60_000))
    const body =
      minutesLate > 1
        ? `This was due ${minutesLate} minutes ago: ${task.title}`
        : task.title
    this.taskStore.markReminderDelivered(task.id)
    this.onReminder?.({ task, minutesLate, body })

    if (this.showNative && Notification.isSupported()) {
      const notification = new Notification({
        title: 'Oz Reminder',
        body,
        silent: false,
      })
      notification.on('click', () => this.onOpen?.(task))
      notification.show()
    }
  }
}

module.exports = { ReminderScheduler }
