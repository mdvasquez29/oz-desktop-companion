import { useEffect, useState } from 'react'
import { Archive, Bell, CalendarDays, Check, ChevronDown, ChevronUp, Clock3, GripHorizontal, MessageCircle, Minus, RotateCcw, Send, Settings, StickyNote, Trash2, X } from 'lucide-react'
import OzCharacter from './components/OzCharacter/OzCharacter.jsx'
import { getOzReflex } from './components/OzChat/ozDemoBehavior.js'
import { stableSpeechState } from './components/OzChat/speechPresentation.js'
import './OzDesktop.css'
import help from '../electron/help.json'

const demo = new URLSearchParams(location.search).get('demo') === '1'
function publishState(payload) {
  window.ozDesktop?.publishState(payload)
}

function CreatureWindow() {
  const [oz, setOz] = useState({
    state: 'idle',
    message: '',
    userMessage: '',
  })
  const [bubbleExpanded, setBubbleExpanded] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => window.ozDesktop?.onState(setOz), [])

  function toggleBubble() {
    const nextExpanded = !bubbleExpanded
    setBubbleExpanded(nextExpanded)
    window.ozDesktop?.setBubbleExpanded(nextExpanded)
  }

  function wakeOz() {
    window.ozDesktop?.wake()
  }

  function dragOz(event) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setIsDragging(true)
    window.ozDesktop?.dragCreature({ phase: 'start', screenX: event.screenX, screenY: event.screenY })
  }

  function moveOz(event) {
    if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) return
    window.ozDesktop?.dragCreature({ phase: 'move', screenX: event.screenX, screenY: event.screenY })
  }

  function stopDraggingOz(event) {
    window.ozDesktop?.dragCreature({ phase: 'end', screenX: event.screenX, screenY: event.screenY })
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    setIsDragging(false)
  }
  return (
    <main className="oz-desktop-creature">
      <div className="oz-desktop-drag-region" aria-hidden="true" />
      <OzCharacter
        state={oz.state}
        message={oz.message}
        onClick={wakeOz}
        bubbleExpanded={bubbleExpanded}
        onBubbleToggle={oz.message ? toggleBubble : undefined}
        onPointerDown={dragOz}
        onPointerMove={moveOz}
        onPointerUp={stopDraggingOz}
        onPointerCancel={stopDraggingOz}
        dragging={isDragging}
      />
    </main>
  )
}
function NoteCard({ note, onSave, onDelete }) {
  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const changed = title !== note.title || body !== note.body
  return <article className="oz-note-card">
    <input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Note title" maxLength={200} />
    <textarea value={body} onChange={(event) => setBody(event.target.value)} aria-label="Note text" maxLength={12000} rows={4} />
    <footer>
      <span>{new Intl.DateTimeFormat([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(note.updated_at))}</span>
      <div><button type="button" disabled={!changed || (!title.trim() && !body.trim())} onClick={() => onSave(note, { title, body })}>Save</button><button type="button" className="oz-note-delete" onClick={() => onDelete(note)} title="Delete note"><Trash2 size={14} /></button></div>
    </footer>
  </article>
}
function DayPanel({ onClose, showSettings, setShowSettings, companionName }) {
  const [view, setView] = useState(() => {
    const saved = window.localStorage.getItem('oz.dayView') || 'tasks'
    return ['notes','tasks','reminders','completed','today','upcoming'].includes(saved) ? saved : 'tasks'
  })
  const [tasks, setTasks] = useState([])
  const [notes, setNotes] = useState([])
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskDate, setNewTaskDate] = useState('')
  const [newReminderTitle, setNewReminderTitle] = useState('')
  const [newReminderAt, setNewReminderAt] = useState('')
  const [newNote, setNewNote] = useState('')

  useEffect(() => {
    window.localStorage.setItem('oz.dayView', view)
  }, [view])
  useEffect(() => {
    let active = true
    if (view === 'notes') window.ozDesktop.listNotes().then((result) => { if (active) setNotes(Array.isArray(result) ? result : []) })
    const unsubscribe = window.ozDesktop.onNotesChanged(() => window.ozDesktop.listNotes().then((result) => { if (active) setNotes(Array.isArray(result) ? result : []) }))
    return () => { active = false; unsubscribe?.() }
  }, [view])
  async function loadTasks(nextView = view) {
    if (nextView === 'notes') return
    const result = await window.ozDesktop.listTasks(nextView)
    setTasks(Array.isArray(result) ? result : [])
  }

  useEffect(() => {
    let active = true
    if (view === 'notes') return
    window.ozDesktop.listTasks(view).then((result) => {
      if (active) setTasks(Array.isArray(result) ? result : [])
    })
    const unsubscribe = window.ozDesktop.onTasksChanged(() => {
      window.ozDesktop.listTasks(view).then((result) => {
        if (active) setTasks(Array.isArray(result) ? result : [])
      })
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [view])
  async function act(action, task, extra = {}) {
    if (action === 'delete' && !window.confirm(`Permanently delete “${task.title}”?`)) return
    await window.ozDesktop.taskAction({ action, id: task.id, ...extra })
    await loadTasks()
  }

  async function addTask(event) {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title) return
    const result = await window.ozDesktop.taskAction({ action: 'create', title, dueDate: newTaskDate || null })
    if (result?.ok) {
      setNewTaskTitle('')
      await loadTasks('tasks')
    }
  }

  async function addReminder(event) {
    event.preventDefault()
    if (!newReminderTitle.trim() || !newReminderAt) return
    const result = await window.ozDesktop.taskAction({ action: 'create', title: newReminderTitle.trim(), reminderAt: new Date(newReminderAt).toISOString() })
    if (result?.ok) { setNewReminderTitle(''); setNewReminderAt(''); await loadTasks('reminders') }
  }

  async function addNote(event) {
    event.preventDefault()
    if (!newNote.trim()) return
    const result = await window.ozDesktop.noteAction({ action: 'create', body: newNote.trim() })
    if (result?.ok) { setNewNote(''); setNotes(await window.ozDesktop.listNotes()) }
  }

  async function saveNote(note, values) {
    await window.ozDesktop.noteAction({ action: 'update', id: note.id, ...values })
    setNotes(await window.ozDesktop.listNotes())
  }

  async function deleteNote(note) {
    if (!window.confirm(`Permanently delete “${note.title}”?`)) return
    await window.ozDesktop.noteAction({ action: 'delete', id: note.id })
    setNotes(await window.ozDesktop.listNotes())
  }

  const taskDayOptions = Array.from({ length: 8 }, (_, offset) => {
    const date = new Date()
    date.setHours(12, 0, 0, 0)
    date.setDate(date.getDate() + offset)
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : new Intl.DateTimeFormat([], { weekday: 'long', month: 'short', day: 'numeric' }).format(date)
    return { value, label }
  })

  function taskDateOptions(task) {
    const options = [...taskDayOptions]
    if (task?.due_date && !options.some((option) => option.value === task.due_date)) {
      const [year, month, day] = task.due_date.split('-').map(Number)
      options.unshift({ value: task.due_date, label: new Intl.DateTimeFormat([], { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date(year, month - 1, day, 12)) })
    }
    return options
  }
  return (
    <section className="oz-day-panel" aria-label={`${companionName} Day`}>
      <header>
        <div className="oz-day-title-drag">
          <GripHorizontal size={18} aria-hidden="true" />
          <h1>{demo ? 'Demo · fictional data' : 'Local workspace'}</h1>
          <span>Drag window</span>
        </div>
        <div className="oz-day-header-actions">
          <button type="button" onClick={() => { setShowSettings(!showSettings) }} aria-label={`Open ${companionName} settings`} title="Settings">
            <Settings size={17} />
          </button>
          <button type="button" onClick={onClose} aria-label="Close Day panel">
            <X size={18} />
          </button>
        </div>
      </header>
      {showSettings ? <div className="oz-settings-panel">
        <h2>Companion</h2>
        <button type="button" onClick={() => publishState({state:'idle', message:[help.intro, demo ? help.demo : help.local, help.outro].join('\n\n')})}>What can Oz do?</button>
        <p>{demo ? 'Demo · No AI network requests. Email and calendar are fictional. Reminders appear in the app.' : 'Local · No Google account access. Optional model commands: /local or /gemini followed by your question. Only /gemini sends text to Google.'}</p>
        <p>Try “Brief me”, “What’s my name?” or “Remember that I enjoy photography”.</p>
        <h2>About this project</h2>
        <p>{help.about}</p>
      </div> : (
        <>

      <nav className="oz-primary-tabs" aria-label={`${companionName} tools`}>
        {['reminders', 'notes', 'tasks'].map((option) => (
          <button
            type="button"
            className={view === option ? 'is-active' : ''}
            onClick={() => setView(option)}
            key={option}
          >
            {option === 'tasks' ? 'Tasks' : option}
          </button>
        ))}
        <select value={['reminders', 'notes', 'tasks'].includes(view) ? '' : view} onChange={(event) => event.target.value && setView(event.target.value)} aria-label={`More ${companionName} workspace views`}>
          <option value="">More</option>
          <option value="today">Today</option><option value="upcoming">Upcoming</option><option value="completed">Completed</option>
        </select>
      </nav>

      {view === 'notes' ? <div className="oz-notes-panel">
        <form className="oz-note-quick-add" onSubmit={addNote}><StickyNote size={17} /><textarea value={newNote} onChange={(event) => setNewNote(event.target.value)} placeholder="Write a note…" aria-label="New note" rows={2} maxLength={12000} /><button type="submit" disabled={!newNote.trim()}>Add note</button></form>
        {notes.length ? notes.map((note) => <NoteCard note={note} onSave={saveNote} onDelete={deleteNote} key={note.id} />) : <div className="oz-day-empty"><StickyNote size={28} /><strong>No notes yet.</strong><span>Capture an idea without turning it into a task.</span></div>}
      </div> : <div className="oz-day-task-list">
        {view === 'reminders' && <form className="oz-reminder-quick-add" onSubmit={addReminder}>
          <Bell size={17} />
          <input value={newReminderTitle} onChange={(event) => setNewReminderTitle(event.target.value)} placeholder="Remind me to…" aria-label="Reminder title" maxLength={300} />
          <input type="datetime-local" value={newReminderAt} onChange={(event) => setNewReminderAt(event.target.value)} aria-label="Reminder date and time" />
          <button type="submit" disabled={!newReminderTitle.trim() || !newReminderAt}>Add</button>
        </form>}
        {view === 'tasks' && <form className="oz-task-quick-add" onSubmit={addTask}>
          <input value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} placeholder="Add a task…" aria-label="New task title" maxLength={300} />
          <select value={newTaskDate} onChange={(event) => setNewTaskDate(event.target.value)} aria-label="Task day">
            <option value="">Unscheduled</option>
            {taskDayOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
          </select>
          <button type="submit" disabled={!newTaskTitle.trim()}>Add</button>
        </form>}
        {view === 'upcoming' && <section className="oz-today-overview"><div className="oz-today-title"><span>Upcoming</span><strong>Tomorrow only</strong></div></section>}
        {tasks.length === 0 ? (
          <div className="oz-day-empty">
            {view === 'reminders' ? <Bell size={28} /> : <CalendarDays size={28} />}
            <strong>{view === 'completed' ? 'Nothing completed yet.' : view === 'tasks' ? 'Your Tasks are clear.' : view === 'reminders' ? 'No reminders scheduled.' : 'Nothing here yet.'}</strong>
            <span>{view === 'reminders' ? 'Add one above or tell Oz naturally.' : 'Try: “Add laundry to my tasks.”'}</span>
          </div>
        ) : (
          tasks.map((task) => (
            <article className={`oz-day-task oz-priority-${task.priority}`} key={task.id}>
              <div className="oz-day-task-copy">
                <strong>{task.title}</strong>
                <span>
                  {[task.due_date,task.due_time].filter(Boolean).join(' · ') || 'Unscheduled'}
                  {task.priority !== 'none' ? ` · ${task.priority} priority` : ''}
                  {task.reminder_status === 'scheduled' ? ' · reminder on' : ''}
                </span>
                {view === 'tasks' && task.status !== 'completed' && <select className="oz-task-day-select" value={task.due_date || ''} onChange={(event) => act('schedule', task, { dueDate: event.target.value || null })} aria-label={`Move ${task.title} to a day`}>
                  <option value="">Unscheduled</option>
                  {taskDateOptions(task).map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                </select>}
              </div>
              <div className="oz-day-task-actions">
                {view === 'tasks' && task.status !== 'completed' && <>
                  <button type="button" onClick={() => act('reorder', task, { direction: 'up' })} title="Move earlier within this day"><ChevronUp size={15} /></button>
                  <button type="button" onClick={() => act('reorder', task, { direction: 'down' })} title="Move later within this day"><ChevronDown size={15} /></button>
                </>}
                {task.status !== 'completed' && (
                  <button type="button" onClick={() => act('complete', task)} title="Complete">
                    <Check size={16} />
                  </button>
                )}
                {task.reminder_status === 'delivered' && (
                  <button type="button" onClick={() => act('snooze', task, { minutes: 10 })} title="Snooze 10 minutes">
                    <Clock3 size={16} />
                  </button>
                )}
                <button type="button" onClick={() => act('archive', task)} title="Archive">
                  <Archive size={15} />
                </button>
                <button type="button" onClick={() => act('delete', task)} title="Delete permanently">
                  <Trash2 size={15} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>}
        </>
      )}
    </section>
  )
}

function ChatBarWindow() {
  const companionName = 'Oz'
  const companionShortName = companionName
  const [input, setInput] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [showDay, setShowDay] = useState(true)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => window.ozDesktop.onOpenSettings(() => {
    setIsCollapsed(false)
    setShowDay(true)
    setShowSettings(true)
  }), [])

  useEffect(() => {
    window.localStorage.setItem('oz.dayPanelOpen', String(showDay))
    window.ozDesktop?.setDayPanelOpen(showDay)
  }, [showDay])

  function toggleDay(nextValue = !showDay) {
    setShowDay(nextValue)
    setIsCollapsed(false)
    if (!nextValue) setShowSettings(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const cleanInput = input.trim()
    if (!cleanInput || isThinking) return

    const greeting = /^(?:(?:hi|hello|hey)(?:\s+oz)?|oz\s+(?:hi|hello|hey))[.!?,\s]*$/i.test(cleanInput)
    const reflex = greeting || cleanInput.startsWith('/') ? null : getOzReflex(cleanInput)
    setInput('')
    setIsThinking(true)
    if (reflex) {
      const presentedReply = reflex.reply
      const visualOnly = Boolean(reflex.emote) || ['dance', 'angry', 'nervous', 'cool', 'shy', 'tired', 'surprised', 'proud', 'playful', 'focused', 'embarrassed', 'hug', 'confused', 'grounded', 'sprout', 'reflective', 'release', 'grow'].includes(reflex.state)
      publishState({
        state: reflex.state,
        message: visualOnly ? '' : presentedReply,
        userMessage: cleanInput,
        visualOnly,
      })
      setIsThinking(false)
      return
    }

    publishState({
      state: 'thinking',
        message: 'Let me think…',
      userMessage: cleanInput,
    })

    try {
      const result = await window.ozDesktop.askOz({
        message: cleanInput,
      })

      if (!result?.ok) throw new Error(result?.error || `${companionName} did not return a response.`)
      const presentedReply = result.reply.slice(0,8000)

      publishState({
        state: stableSpeechState(result.state || 'happy'),
        message: presentedReply,
        userMessage: cleanInput,
      })
    } catch (error) {
      publishState({
        state: 'concerned',
        message: error.message || 'No response. Please try again.',
        userMessage: cleanInput,
      })
    } finally {
      setIsThinking(false)
    }
  }

  function handleReset() {
    setInput('')
    setIsThinking(false)
    publishState({ state: 'idle', message: '', userMessage: '' })
  }

  function minimizeChat() {
    setShowDay(false)
    setShowSettings(false)
    setIsCollapsed(true)
    window.ozDesktop?.setDayPanelOpen(false)
  }

  return (
    <main className={`oz-desktop-bar${isCollapsed ? ' oz-desktop-bar--collapsed' : ''}${showDay ? ' oz-desktop-bar--day' : ''}`}>
      <div className="oz-desktop-bar-drag" aria-label="Drag chat bar">
        <GripHorizontal size={14} />
        <span>Drag</span>
      </div>

      {showDay && <DayPanel onClose={() => toggleDay(false)} showSettings={showSettings} setShowSettings={setShowSettings} companionName={companionName} />}

      {isCollapsed ? (
        <button className="oz-desktop-chat-reopen" type="button" onClick={() => setIsCollapsed(false)}>
          <MessageCircle size={17} />
          Ask {companionShortName}
        </button>
      ) : (
        <form className="oz-desktop-chat-form" onSubmit={handleSubmit}>
          <button type="button" onClick={() => toggleDay()} aria-label="Open Day and tasks" title="My day">
            <CalendarDays size={18} />
          </button>
          <button type="button" onClick={handleReset} aria-label={`Reset ${companionName}`}>
            <RotateCcw size={18} />
          </button>
          <label className="sr-only" htmlFor="oz-desktop-input">
            Message {companionName}
          </label>
          <input
            id="oz-desktop-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onInput={() => window.ozDesktop?.activity()}
            placeholder={demo ? 'Demo · Try “Brief me”' : `Ask ${companionShortName}…`}
            maxLength={4000}
            disabled={isThinking}
            autoFocus
          />
          <button type="button" onClick={minimizeChat} aria-label="Minimize Oz chat and panels" title="Minimize Oz chat">
            <Minus size={19} />
          </button>
          <button className="oz-desktop-send" type="submit" disabled={!input.trim() || isThinking} aria-label="Send">
            <Send size={20} />
          </button>
        </form>
      )}
    </main>
  )
}

export default function OzDesktop({ mode }) {
  return mode === 'bar' ? <ChatBarWindow /> : <CreatureWindow />
}
