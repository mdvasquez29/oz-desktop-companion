const { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray, session } = require('electron')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const path = require('node:path')
const { ReminderScheduler } = require('./reminders/reminderScheduler.cjs')
const { anchoredResizeBounds, clampPosition, stableRestoreState } = require('./animation/emoteLifecycle.cjs')
const { DEFAULT_POINTER_AVOIDANCE, chooseEscapeDestination, movementSuppressionReason, pointerDistance, updateAvoidanceLatch } = require('./animation/pointerAvoidance.cjs')
const { resolveEdition } = require('./edition.cjs')
const { openWorkspace } = require('./workspace.cjs')
const { valid } = require('./validation.cjs')
const demo = process.argv.includes('--demo')
const smoke = process.argv.includes('--smoke')
const root = smoke ? fs.mkdtempSync(path.join(app.getPath('temp'), 'oz-check-')) :
  path.join(app.getPath('appData'), 'Oz Portfolio', demo ? 'demo' : 'local')
fs.mkdirSync(root, { recursive: true, mode: 0o700 })
app.setPath('userData', root)
app.setPath('sessionData', root)
app.setName('Oz Portfolio')
if (!app.requestSingleInstanceLock()) app.exit(0)
app.on('second-instance', () => showOz())
let workspace, reminderScheduler
const edition = resolveEdition()
const allowedStates = new Set([
  'idle',
  'greeting',
  'thinking',
  'happy',
  'concerned',
  'reminder',
  'dance',
  'sleeping',
  'awake',
  'hug',
  'angry',
  'nervous',
  'cool',
  'shy',
  'tired',
  'surprised',
  'proud',
  'playful',
  'focused',
  'embarrassed',
  'confused',
  'grounded',
  'sprout',
  'reflective',
  'release',
  'grow',
])
const creatureSizes = {
      quiet: { width: 250, height: 230 },
      compact: { width: 430, height: 455 },
      expanded: { width: 520, height: 600 },
    }
const temporaryVisualStates = new Set([
  'dance', 'awake', 'angry', 'nervous', 'cool', 'shy', 'tired', 'surprised', 'proud',
  'playful', 'focused', 'embarrassed', 'hug', 'confused', 'grounded', 'sprout',
  'reflective', 'release', 'grow',
])
let creatureWindow
let chatWindow
let tray
let wanderTimer
let wanderEnabled = true
let movementPausedUntil = 0
let driftPosition
let wanderDestination
let destinationStartedAt = 0
let destinationPauseUntil = 0
let lastPositionChangeAt = Date.now()
let currentOzState = {
  state: 'idle',
  message: '',
  userMessage: '',
}
let creatureDrag = null
let manualDragPauseUntil = 0
let creatureBubbleExpanded = false
let activeCompanionEmote = null
let pointerAvoidanceArmed = true
let pointerAvoidanceCooldownUntil = 0
let pointerAvoidanceBias = 1
let creatureIsMoving = false
let creatureMovementDirection = 'right'

function desktopUrl(mode) {

  return {
    file: path.join(__dirname, '..', 'dist', 'index.html'),
    options: { query: { desktop: mode, edition: edition.id, demo: demo ? '1' : '0' } },
  }
}
function startWandering() {
  clearInterval(wanderTimer)
  if (!creatureWindow) return

  const bounds = creatureWindow.getBounds()
  driftPosition = { x: bounds.x, y: bounds.y }
  wanderDestination = null

  function chooseDestination(currentBounds) {
    const workArea = screen.getDisplayMatching(currentBounds).workArea
    const margin = 18
    const minX = workArea.x + margin
    const maxX = Math.max(minX, workArea.x + workArea.width - currentBounds.width - margin)
    const minY = workArea.y + margin
    const maxY = Math.max(minY, workArea.y + workArea.height - currentBounds.height - margin)
    const chatBounds = chatWindow?.isVisible() ? chatWindow.getBounds() : null
    let candidate
    for (let attempt = 0; attempt < 12; attempt += 1) {
        candidate = {
          x: Math.round(minX + Math.random() * (maxX - minX)),
          y: Math.round(minY + Math.random() * (maxY - minY)),
        }
      const overlapsChat =
        chatBounds &&
        candidate.x < chatBounds.x + chatBounds.width &&
        candidate.x + currentBounds.width > chatBounds.x &&
        candidate.y < chatBounds.y + chatBounds.height &&
        candidate.y + currentBounds.height > chatBounds.y
      if (!overlapsChat) break
    }
    wanderDestination = candidate
    destinationStartedAt = Date.now()
  }

  wanderTimer = setInterval(() => {
    if (!creatureWindow || creatureWindow.isDestroyed() || !creatureWindow.isVisible() || !wanderEnabled) return
    const now = Date.now()
    const suppressionReason = movementSuppressionReason({
      dragging: Boolean(creatureDrag), activeEmote: Boolean(activeCompanionEmote), state: currentOzState.state,
      hasMessage: Boolean(currentOzState.message) && !edition.walksWhileSpeaking, now, movementPausedUntil, manualDragPauseUntil, destinationPauseUntil,
    })
    if (suppressionReason) {
      setCreatureMoving(false)
      return
    }

    const currentBounds = creatureWindow.getBounds()
    const workArea = screen.getDisplayMatching(currentBounds).workArea
    const minX = workArea.x
    const maxX = workArea.x + workArea.width - currentBounds.width
    const minY = workArea.y
    const maxY = workArea.y + workArea.height - currentBounds.height

    const cursor = screen.getCursorScreenPoint()
    const cursorDistance = pointerDistance(cursor, currentBounds)
    const latch = updateAvoidanceLatch({ armed: pointerAvoidanceArmed, cooldownUntil: pointerAvoidanceCooldownUntil, distance: cursorDistance, now })
    pointerAvoidanceArmed = latch.armed
    if (latch.trigger) {
      wanderDestination = chooseEscapeDestination({ cursor, bounds: currentBounds, workArea, targetDistance: DEFAULT_POINTER_AVOIDANCE.targetDistance, bias: pointerAvoidanceBias })
      pointerAvoidanceBias *= -1
      pointerAvoidanceCooldownUntil = now + DEFAULT_POINTER_AVOIDANCE.cooldownMs
      destinationStartedAt = now
      destinationPauseUntil = 0
    }

    if (wanderEnabled && (!wanderDestination || now - destinationStartedAt > 35_000 || now - lastPositionChangeAt > 30_000)) {
      driftPosition = {
        x: Math.min(Math.max(currentBounds.x, minX), maxX),
        y: Math.min(Math.max(currentBounds.y, minY), maxY),
      }
      chooseDestination(currentBounds)
    }

    if (!wanderDestination) return
    const dx = wanderDestination.x - driftPosition.x
    const dy = wanderDestination.y - driftPosition.y
    const distance = Math.hypot(dx, dy)
    if (distance < 2) {
      setCreatureMoving(false)
      driftPosition = { ...wanderDestination }
      wanderDestination = null
      destinationPauseUntil = now + 3500 + Math.random() * 6500
      return
    }

    // Keep fractional positions between ticks; round only at the window boundary.
    const speed = edition.movementSpeed
    driftPosition.x = Math.min(Math.max(driftPosition.x + (dx / distance) * speed, minX), maxX)
    driftPosition.y = Math.min(Math.max(driftPosition.y + (dy / distance) * speed, minY), maxY)
    const nextX = Math.round(driftPosition.x)
    const nextY = Math.round(driftPosition.y)
    if (nextX !== currentBounds.x || nextY !== currentBounds.y) {
      lastPositionChangeAt = now
      setCreatureMoving(true, dx >= 0 ? 'right' : 'left')
    }
    creatureWindow.setPosition(nextX, nextY, false)
  }, 50)
}

function setCreatureMoving(moving, direction = 'right') {
  const next = Boolean(moving)
  const nextDirection = direction === 'left' ? 'left' : 'right'
  if (creatureIsMoving === next && (!next || creatureMovementDirection === nextDirection)) return
  creatureIsMoving = next
  creatureMovementDirection = nextDirection
  creatureWindow?.webContents.send('oz:movement', { moving: next, direction: nextDirection })
}

function resizeCreatureWindow() {
  if (!creatureWindow || creatureWindow.isDestroyed()) return
  const oldBounds = creatureWindow.getBounds()
  const nextSize = currentOzState.message
    ? creatureBubbleExpanded ? creatureSizes.expanded : creatureSizes.compact
    : creatureSizes.quiet
  if (oldBounds.width === nextSize.width && oldBounds.height === nextSize.height) return
  const display = screen.getDisplayMatching(oldBounds)
  const nextBounds = anchoredResizeBounds(oldBounds, nextSize, display.workArea)
  movementPausedUntil = Date.now() + 1200
  driftPosition = { x: nextBounds.x, y: nextBounds.y }
  creatureWindow.setBounds(nextBounds, false)
}

function setCreatureBubbleExpanded(expanded) {
  creatureBubbleExpanded = Boolean(expanded)
  resizeCreatureWindow()
}

function restoreCreaturePosition(position) {
  if (!creatureWindow || creatureWindow.isDestroyed() || !position) return
  const bounds = creatureWindow.getBounds()
  const display = screen.getDisplayNearestPoint({ x: position.x, y: position.y })
  const area = display.workArea
  const safe = clampPosition(position, bounds, area)
  creatureWindow.setPosition(safe.x, safe.y, false)
  driftPosition = safe
  wanderDestination = null
}

function finishTemporaryCompanionEmote({ restoreState = true } = {}) {
  const active = activeCompanionEmote
  if (!active) return
  activeCompanionEmote = null
  clearTimeout(active.timer)
  if (restoreState) {
    creatureBubbleExpanded = active.snapshot.bubbleExpanded
    publishOzState(active.snapshot.state, { temporaryCleanup: true })
  }
  restoreCreaturePosition(active.snapshot.position)
  movementPausedUntil = Date.now() + 1200
}

function playTemporaryCompanionEmote(payload) {
  if (!temporaryVisualStates.has(String(payload?.state || '')) && !payload?.visualOnly) return publishOzState(payload)
  if (activeCompanionEmote) finishTemporaryCompanionEmote()
  const bounds = creatureWindow?.getBounds()
  const previous = stableRestoreState(currentOzState)
  const token = Symbol('companion-emote')
  const snapshot = { state: previous, position: bounds ? { x: bounds.x, y: bounds.y } : null, bubbleExpanded: creatureBubbleExpanded }
  activeCompanionEmote = { token, snapshot, timer: null }
  movementPausedUntil = Number.POSITIVE_INFINITY
  manualDragPauseUntil = Math.max(manualDragPauseUntil, Date.now() + 5000)
  wanderDestination = null
  publishOzState(payload, { temporaryPlayback: true })
  const duration = 2000
  const timer = setTimeout(() => {
    if (activeCompanionEmote?.token === token) finishTemporaryCompanionEmote()
  }, duration)
  if (activeCompanionEmote?.token === token) activeCompanionEmote.timer = timer
}

function publishOzState(payload, options = {}) {
  if (activeCompanionEmote && !options.temporaryPlayback && !options.temporaryCleanup) {
    finishTemporaryCompanionEmote({ restoreState: false })
  }
  const previousState = currentOzState.state
  const state = allowedStates.has(payload?.state) ? payload.state : 'idle'
  currentOzState = {
    state,
    message: typeof payload?.message === 'string' ? payload.message.slice(0, 8000) : '',
    userMessage: typeof payload?.userMessage === 'string' ? payload.userMessage.slice(0, 4000) : '',
    taskId: typeof payload?.taskId === 'string' ? payload.taskId : null,
  }
  if (currentOzState.message) {
    movementPausedUntil = Math.max(movementPausedUntil, Date.now() + 5000)
    wanderDestination = null
  }
  if (!currentOzState.message && !options.temporaryPlayback) creatureBubbleExpanded = false
  if (!options.temporaryPlayback && !options.preserveWindowSize) resizeCreatureWindow()
  creatureWindow?.webContents.send('oz:state', currentOzState)
  if (previousState !== 'sleeping' && state === 'sleeping') {
    wanderDestination = null
  } else if (previousState === 'sleeping' && state !== 'sleeping') {
    pointerAvoidanceArmed = true
    pointerAvoidanceCooldownUntil = Date.now() + DEFAULT_POINTER_AVOIDANCE.cooldownMs
  }
}

function markInteraction(pauseMs = 1800, wakeReason = 'user_interaction') {

  movementPausedUntil = Math.max(movementPausedUntil, Date.now() + pauseMs)
  if (currentOzState.state === 'sleeping') {
    publishOzState({ state: 'awake', message: '' }, { wakeReason })
    setTimeout(() => {
      if (currentOzState.state === 'awake') publishOzState({ state: 'idle', message: '' })
    }, 1200)
  }
}

function secureWindowOptions(options) {
  return {
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    ...options,
  }
}

function protectNavigation(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
}
function loadDesktopRoute(window, mode) {
  const target = desktopUrl(mode)
  if (typeof target === 'string') return window.loadURL(target)
  return window.loadFile(target.file, target.options)
}

function createDesktopWindows() {
  const workArea = screen.getPrimaryDisplay().workArea
  const initialCreatureSize = currentOzState.message ? creatureSizes.compact : creatureSizes.quiet
  const creatureWidth = initialCreatureSize.width
  const creatureHeight = initialCreatureSize.height
  const chatWidth = Math.min(720, workArea.width - 40)
  const chatHeight = 92

  creatureWindow = new BrowserWindow(
    secureWindowOptions({
      width: creatureWidth,
      height: creatureHeight,
      x: workArea.x + workArea.width - creatureWidth - 28,
      y: workArea.y + workArea.height - creatureHeight - 126,
      resizable: false,
    }),
  )

  chatWindow = new BrowserWindow(
    secureWindowOptions({
      width: chatWidth,
      height: chatHeight,
      x: workArea.x + Math.round((workArea.width - chatWidth) / 2),
      y: workArea.y + workArea.height - chatHeight - 22,
      resizable: true,
      minWidth: 420,
      maxHeight: workArea.height,
    }),
  )

  for (const window of [creatureWindow, chatWindow]) {
    window.setAlwaysOnTop(true, 'floating')
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    window.setWindowButtonVisibility?.(false)
    protectNavigation(window)
    window.on('close', (event) => {
      if (!app.isQuitting) {
        event.preventDefault()
        window.hide()
      }
    })
  }

  creatureWindow.webContents.on('did-finish-load', () => {
    creatureWindow.webContents.send('oz:state', currentOzState)
    creatureWindow.webContents.send('oz:movement', { moving: creatureIsMoving, direction: creatureMovementDirection })
  })
  creatureWindow.on('move', () => {
    const bounds = creatureWindow.getBounds()
    const expectedX = Math.round(driftPosition?.x ?? bounds.x)
    const expectedY = Math.round(driftPosition?.y ?? bounds.y)
    if (Math.abs(bounds.x - expectedX) <= 1 && Math.abs(bounds.y - expectedY) <= 1) return
    driftPosition = { x: bounds.x, y: bounds.y }
    wanderDestination = null
    markInteraction(12_000)
  })

  Promise.all([loadDesktopRoute(creatureWindow, 'creature'), loadDesktopRoute(chatWindow, 'bar')]).then(() => {
    creatureWindow.showInactive()
    chatWindow.show()
    startWandering()
    if (smoke) runSmoke().catch(error => { console.error(error.message); app.exit(1) })
  })
}

function showOz() {
  creatureWindow?.showInactive()
  chatWindow?.show()
  chatWindow?.focus()
}

function hideOz() {
  finishTemporaryCompanionEmote()
  creatureWindow?.hide()
  chatWindow?.hide()
}

function openSettings() {
  showOz()
  setDayPanelOpen(true)
  chatWindow?.webContents.send('oz:open-settings')
}

function setDayPanelOpen(open) {
  if (!chatWindow || chatWindow.isDestroyed()) return
  const bounds = chatWindow.getBounds()
  const workArea = screen.getDisplayMatching(bounds).workArea
  const height = open ? (Math.min(580, workArea.height - 40)) : 92
  const y = Math.min(Math.max(bounds.y + bounds.height - height, workArea.y), workArea.y + workArea.height - height)
  chatWindow.setBounds({ x: bounds.x, y, width: bounds.width, height }, true)
}

function createMenuBarItem() {
  tray?.destroy()
  const iconPath = path.join(__dirname, '..', ...edition.trayIcon)
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 })
  icon.setTemplateImage(true)
  tray = new Tray(icon)
  tray.setToolTip(edition.name)
  const trayMenu = Menu.buildFromTemplate([
      { label: `Show ${edition.shortName}`, accelerator: 'CommandOrControl+Shift+O', click: showOz },
      { label: `Hide ${edition.shortName}`, accelerator: 'CommandOrControl+W', click: hideOz },
      { label: 'Settings…', click: openSettings },
      {
        id: 'wander',
        label: edition.wanderLabel,
        type: 'checkbox',
        checked: wanderEnabled,
        click: (item) => {
          wanderEnabled = item.checked
        },
      },
      { type: 'separator' },
      {
        label: `Quit ${edition.shortName}`,
        accelerator: 'CommandOrControl+Q',
        click: () => {
          app.isQuitting = true
          app.quit()
        },
      },
    ])
  tray.setContextMenu(trayMenu)
  tray.on('click', showOz)

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: edition.name,
        submenu: [
          { label: `Show ${edition.shortName}`, accelerator: 'CommandOrControl+Shift+O', click: showOz },
          { label: `Hide ${edition.shortName}`, accelerator: 'CommandOrControl+W', click: hideOz },
          { label: 'Settings…', click: openSettings },
          { type: 'separator' },
          {
            label: `Quit ${edition.shortName}`,
            accelerator: 'CommandOrControl+Q',
            click: () => {
              app.isQuitting = true
              app.quit()
            },
          },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
    ]),
  )
}


function trusted(event, role) {
  if (app.isQuitting) return false
  const win = role === 'bar' ? chatWindow : creatureWindow
  const frame = event.senderFrame
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !frame || frame !== event.sender.mainFrame) return false
  const url = new URL(frame.url)
  const roleMatches = url.searchParams.get('desktop') === role
  url.search = ''
  url.hash = ''
  return roleMatches && url.href === pathToFileURL(desktopUrl(role).file).href
}
function on(channel, handler) {
  const role = ['oz:creature-drag','oz:bubble-expanded','oz:wake'].includes(channel) ? 'creature' : 'bar'
  ipcMain.on(channel, (event, data) => {
    if (trusted(event, role) && valid(channel, data)) handler(event, data)
  })
}
function handle(channel, handler) {
  ipcMain.handle(channel, (event, data) => {
    if (!trusted(event, 'bar') || !valid(channel, data)) return {ok:false, error:'Invalid request'}
    return handler(event, data)
  })
}

on('oz:state', (_event, payload) => {
  if (temporaryVisualStates.has(String(payload?.state || '')) || (payload?.visualOnly && payload?.state !== 'sleeping')) playTemporaryCompanionEmote(payload)
  else publishOzState(payload, { preserveWindowSize: Boolean(payload?.visualOnly) })
})
on('oz:activity', () => markInteraction())
on('oz:wake', () => markInteraction(1800, 'explicit_wake_or_click'))
on('oz:day-panel', (_event, open) => setDayPanelOpen(Boolean(open)))
on('oz:bubble-expanded', (_event, expanded) => {
  setCreatureBubbleExpanded(Boolean(expanded))
})
on('oz:creature-drag', (_event, payload) => {
  if (!creatureWindow || creatureWindow.isDestroyed()) return
  const phase = payload?.phase
  const screenX = Number(payload?.screenX)
  const screenY = Number(payload?.screenY)
  if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return
  if (phase === 'start') {
    finishTemporaryCompanionEmote()
    const bounds = creatureWindow.getBounds()
    creatureDrag = { offsetX: screenX - bounds.x, offsetY: screenY - bounds.y }
    manualDragPauseUntil = Number.POSITIVE_INFINITY
    markInteraction(12_000, 'drag')
    setCreatureMoving(true)
    return
  }
  if (phase === 'end') {
    creatureDrag = null
    manualDragPauseUntil = Date.now() + 15_000
    markInteraction(12_000)
    setCreatureMoving(false)
    return
  }
  if (phase !== 'move' || !creatureDrag) return
  const bounds = creatureWindow.getBounds()
  const display = screen.getDisplayNearestPoint({ x: Math.round(screenX), y: Math.round(screenY) })
  const workArea = display.workArea
  const visibleEdge = 90
  const x = Math.min(
    Math.max(Math.round(screenX - creatureDrag.offsetX), workArea.x - bounds.width + visibleEdge),
    workArea.x + workArea.width - visibleEdge,
  )
  const y = Math.min(
    Math.max(Math.round(screenY - creatureDrag.offsetY), workArea.y - bounds.height + visibleEdge),
    workArea.y + workArea.height - visibleEdge,
  )
  driftPosition = { x, y }
  wanderDestination = null
  creatureWindow.setPosition(x, y, false)
  setCreatureMoving(true, x >= bounds.x ? 'right' : 'left')
  markInteraction(12_000)
})
handle('oz:tasks:list', (_event, view) => taskStore.list(view))
handle('oz:tasks:action', (_event, payload) => {
  if (payload?.action === 'create') {
    const reminderAt = payload.reminderAt || null
    const reminderDate = reminderAt ? new Date(reminderAt) : null
    const task = taskStore.create({
      title: payload.title,
      dueDate: payload.dueDate || (reminderDate && !Number.isNaN(reminderDate.getTime()) ? `${reminderDate.getFullYear()}-${String(reminderDate.getMonth() + 1).padStart(2, '0')}-${String(reminderDate.getDate()).padStart(2, '0')}` : null),
      dueTime: reminderDate && !Number.isNaN(reminderDate.getTime()) ? `${String(reminderDate.getHours()).padStart(2, '0')}:${String(reminderDate.getMinutes()).padStart(2, '0')}` : null,
      reminderAt: reminderDate && !Number.isNaN(reminderDate.getTime()) ? reminderDate.toISOString() : null,
    })
    if (task.reminder_at) reminderScheduler?.start()
    chatWindow?.webContents.send('oz:tasks:changed')
    return { ok: true, task }
  }
  const id = typeof payload?.id === 'string' ? payload.id : ''
  if (!id) return { ok: false, error: 'A task ID is required.' }
  let task
  if (payload.action === 'complete') {
    task = taskStore.complete(id)
    if (task) {
      playTemporaryCompanionEmote({ state: 'dance', visualOnly: true })
    }
  } else if (payload.action === 'snooze') {
    task = taskStore.snooze(id, Number(payload.minutes) || 10)
    reminderScheduler.start()
  } else if (payload.action === 'archive') {
    task = taskStore.archive(id)
  } else if (payload.action === 'delete') {
    task = taskStore.delete(id)
  } else if (payload.action === 'dismiss') {
    task = taskStore.cancelReminder(id)
  } else if (payload.action === 'schedule') {
    task = taskStore.schedule(id, payload.dueDate)
  } else if (payload.action === 'reorder') {
    task = taskStore.reorder(id, payload.direction)
  } else {
    return { ok: false, error: 'Unknown task action.' }
  }
  return task ? { ok: true, task } : { ok: false, error: 'Task not found.' }
})
handle('oz:notes:list', () => noteStore.list())
handle('oz:notes:action', (_event, payload) => {
  let note
  if (payload?.action === 'create') note = noteStore.create({ title: payload.title, body: payload.body })
  else if (payload?.action === 'update') note = noteStore.update(String(payload.id || ''), { title: payload.title, body: payload.body })
  else if (payload?.action === 'delete') note = noteStore.delete(String(payload.id || ''))
  else return { ok: false, error: 'Unknown note action.' }
  if (note) chatWindow?.webContents.send('oz:notes:changed')
  return note ? { ok: true, note } : { ok: false, error: 'Note not found.' }
})


let busy = false
handle('oz:chat', async (_event, {message}) => {
  if (busy) return { ok: false, error: 'Please wait for the previous reply.' }
  busy = true
  try {
    const reply = await workspace.answer(message.trim(), edition)
    if (app.isQuitting || chatWindow.isDestroyed()) return {ok:false}
    chatWindow.webContents.send('oz:tasks:changed')
    return { ok: true, reply: reply.slice(0,8000) }
  } catch { return { ok: false, error: 'Could not process that request.' } }
  finally { busy = false }
})

let taskStore, noteStore
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']}, (_details, cb) => cb({cancel:true}))
  workspace = openWorkspace(path.join(root, 'workspace.sqlite'), demo)
  const welcomeMarker = path.join(root, 'welcome-v1')
  if (!smoke && !fs.existsSync(welcomeMarker)) {
    const help = require('./help.json')
    currentOzState = {state:'idle', message:[help.intro, demo ? help.demo : help.local, help.outro].join('\n\n'), userMessage:''}
    fs.writeFileSync(welcomeMarker, 'shown', {mode:0o600})
  }
  taskStore = workspace.tasks
  noteStore = workspace.notes
  createDesktopWindows()
  createMenuBarItem()
  reminderScheduler = new ReminderScheduler({
    taskStore, onOpen: showOz, showNative: !demo && !smoke,
    onReminder: ({body}) => {
      creatureWindow.showInactive()
      publishOzState({state:'reminder', message: 'Reminder · ' + body})
      chatWindow.webContents.send('oz:tasks:changed')
    },
  })
  reminderScheduler.start()
})
app.on('activate', () => showOz())
app.on('before-quit', () => {
  app.isQuitting = true
  clearInterval(wanderTimer)
  reminderScheduler?.stop()
})
app.on('will-quit', () => workspace?.close())

// Only fixed, developer-written probes run under --smoke in a disposable profile.
async function runSmoke() {
  const assert = require('node:assert/strict')
  const probe = script => chatWindow.webContents.executeJavaScript(script)
  const visible = () => creatureWindow.webContents.executeJavaScript(`(async () => {
    for(let i=0; i<80; i++){
      const img = document.querySelector('img')
      if(img?.naturalWidth && img.getBoundingClientRect().height > 0) return true
      await new Promise(r=>setTimeout(r,30))
    }
    throw new Error('Missing character: ' + (document.querySelector('img')?.getAttribute('src') || 'no image'))
  })()`)
  assert.ok(await visible())
  assert.equal(app.getPath('userData'),root)
  assert.equal(app.getPath('sessionData'),root)
  assert.match((await probe("ozDesktop.askOz({message:'What is my name?'})")).reply, demo ? /Alex/ : /haven't taught/)
  assert.ok(await probe("!!document.querySelector('#oz-desktop-input')"))
  assert.equal((await probe("ozDesktop.listTasks('tasks')")).length, demo ? 2 : 0)
  assert.equal((await probe("ozDesktop.listNotes()")).length, demo ? 1 : 0)
  assert.equal(await creatureWindow.webContents.executeJavaScript("ozDesktop.listNotes().then(r=>r.ok===false)"),true)
  assert.equal(await probe(`(async () => {
    for(let i=0;i<60;i++){
      if(document.querySelector('.oz-day-panel')?.clientHeight > 100) return true
      await new Promise(r=>setTimeout(r,30))
    }
    return false
  })()`), true)
  assert.match((await probe("ozDesktop.askOz({message:'Remember that the kiosk is purple'})")).reply,/saved/)
  await probe("ozDesktop.taskAction({action:'create',title:'Review exhibit'})")
  assert.ok(await visible())
  assert.equal((await probe("ozDesktop.listTasks('tasks')")).length, demo ? 3 : 1)
  assert.match((await probe("ozDesktop.askOz({message:'What do you remember about the kiosk?'})")).reply,/purple/)
  await probe("ozDesktop.publishState({state:'happy', message:'', visualOnly:true})")
  await new Promise(resolve => setTimeout(resolve,300))
  assert.ok(await creatureWindow.webContents.executeJavaScript("document.querySelector('img').src.endsWith('/oz/happy.png')"))
  await new Promise(resolve => setTimeout(resolve,2100))
  assert.ok(await creatureWindow.webContents.executeJavaScript("document.querySelector('img').src.endsWith('/oz/idle.png')"))
  const due = taskStore.create({title:'Check prints',reminderAt:new Date(Date.now()-1000).toISOString()})
  reminderScheduler.check()
  assert.equal(taskStore.get(due.id).reminder_status,'delivered')
  assert.match(currentOzState.message,/Check prints/)
  assert.equal(reminderScheduler.check().length,0)
  console.log('PASS: clean startup, windows, IPC isolation, data and animation', demo ? 'demo' : 'local')
  app.quit()
}
