import { useSyncExternalStore } from 'react'

let state = { connected: false, phase: 'home', state: null, error: null }
const listeners = new Set()

function emit() {
  for (const l of listeners) l()
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getState() {
  return state
}

let ws = null

function connect() {
  if (ws && ws.readyState <= 1) return ws
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  ws = new WebSocket(`${proto}://${location.host}/ws`)

  ws.onopen = () => {
    state = { ...state, connected: true, error: null }
    emit()
  }
  ws.onclose = () => {
    state = { ...state, connected: false }
    emit()
    setTimeout(() => { if (state.phase !== 'home') connect() }, 2000)
  }
  ws.onerror = () => {
    state = { ...state, error: 'Greška u vezi. Proveri da li server radi.' }
    emit()
  }
  ws.onmessage = (e) => {
    let msg
    try { msg = JSON.parse(e.data) } catch { return }
    if (msg.type === 'state') {
      state = { ...state, phase: 'game', state: msg.state, error: null }
      emit()
    } else if (msg.type === 'error') {
      state = { ...state, error: msg.error }
      emit()
    }
  }
  return ws
}

export function send(obj) {
  connect()
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj))
}

export function doCreate(name) {
  state = { ...state, phase: 'home', error: null }
  emit()
  send({ type: 'create', name })
}

export function doJoin(name, code) {
  state = { ...state, phase: 'home', error: null }
  emit()
  send({ type: 'join', name, code })
}

export function doAction(action, targetId) {
  send({ type: 'action', action, targetId })
}

export function doChat(text) {
  send({ type: 'action', action: 'chat', text })
}

export function reset() {
  state = { connected: false, phase: 'home', state: null, error: null }
  emit()
}

export function useGame() {
  return useSyncExternalStore(subscribe, getState)
}

// Odmah pokušaj konekcije pri učitavanju
connect()
