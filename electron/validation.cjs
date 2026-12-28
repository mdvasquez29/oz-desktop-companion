const text = (value, max) => typeof value === 'string' && value.length <= max
const date = value => value == null || (text(value,10) && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value))
function valid(channel, data) {
  switch (channel) {
    case 'oz:activity': case 'oz:wake': case 'oz:notes:list': return data === undefined
    case 'oz:day-panel': case 'oz:bubble-expanded': return typeof data === 'boolean'
    case 'oz:tasks:list': return ['today','upcoming','tasks','reminders','completed'].includes(data)
    case 'oz:creature-drag': return ['start','move','end'].includes(data?.phase) &&
      [data.screenX,data.screenY].every(n => Number.isFinite(n) && Math.abs(n) < 100000)
    case 'oz:state': return text(data?.state,32) && text(data.message,8000) &&
      (data.userMessage === undefined || text(data.userMessage,4000)) &&
      (data.visualOnly === undefined || typeof data.visualOnly === 'boolean')
    case 'oz:chat': return text(data?.message,4000) && !!data.message.trim()
  }
  if (!data || (data.action !== 'create' && !(text(data.id,36) && /^[a-f0-9-]{36}$/.test(data.id)))) return false
  if (channel === 'oz:notes:action') {
    return data.action === 'delete' || (['create','update'].includes(data.action) &&
      text(data.body,12000) && text(data.title ?? '',200) && !!(data.body.trim() || data.title?.trim()))
  }
  if (channel !== 'oz:tasks:action') return false
  switch (data.action) {
    case 'create': return text(data.title,300) && !!data.title.trim() && date(data.dueDate) &&
      (data.reminderAt == null || (text(data.reminderAt,32) && Number.isFinite(Date.parse(data.reminderAt))))
    case 'schedule': return date(data.dueDate)
    case 'reorder': return ['up','down'].includes(data.direction)
    case 'snooze': return data.minutes === 10
    default: return ['complete','delete','archive','dismiss'].includes(data.action)
  }
}
module.exports = { valid }
