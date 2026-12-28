const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ozDesktop', {
  askOz(payload) {
    return ipcRenderer.invoke('oz:chat', payload)
  },
  setBubbleExpanded(expanded) {
    ipcRenderer.send('oz:bubble-expanded', Boolean(expanded))
  },
  dragCreature(payload) {
    ipcRenderer.send('oz:creature-drag', {
      phase: payload?.phase,
      screenX: Number(payload?.screenX),
      screenY: Number(payload?.screenY),
    })
  },
  activity() {
    ipcRenderer.send('oz:activity')
  },
  wake() {
    ipcRenderer.send('oz:wake')
  },
  setDayPanelOpen(open) {
    ipcRenderer.send('oz:day-panel', Boolean(open))
  },
  listTasks(view) {
    return ipcRenderer.invoke('oz:tasks:list', view)
  },
  taskAction(payload) {
    return ipcRenderer.invoke('oz:tasks:action', payload)
  },
  listNotes() {
    return ipcRenderer.invoke('oz:notes:list')
  },
  noteAction(payload) {
    return ipcRenderer.invoke('oz:notes:action', payload)
  },
  onOpenSettings(callback) {
    const listener = () => callback()
    ipcRenderer.on('oz:open-settings', listener)
    return () => ipcRenderer.removeListener('oz:open-settings', listener)
  },
  onTasksChanged(callback) {
    const listener = () => callback()
    ipcRenderer.on('oz:tasks:changed', listener)
    return () => ipcRenderer.removeListener('oz:tasks:changed', listener)
  },
  onNotesChanged(callback) {
    const listener = () => callback()
    ipcRenderer.on('oz:notes:changed', listener)
    return () => ipcRenderer.removeListener('oz:notes:changed', listener)
  },
  publishState(payload) {
    ipcRenderer.send('oz:state', payload)
  },
  onState(callback) {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('oz:state', listener)
    return () => ipcRenderer.removeListener('oz:state', listener)
  },
  onMovement(callback) {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('oz:movement', listener)
    return () => ipcRenderer.removeListener('oz:movement', listener)
  },
})
