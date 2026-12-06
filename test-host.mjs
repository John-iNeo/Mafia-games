// test-host.mjs — Automatski domaćin za testiranje.
// Kreira sobu, štampa kod, i automatski vodi igru:
//   - startuje kada ima 10 igrača
//   - zaključava noć posle 8s
//   - zaključava dan posle 20s
// Ti kontrolišeš svih 10 igrača u browseru; ovaj domaćin NE izlazi.

import WebSocket from 'ws'

const URL = 'ws://localhost:8787/ws'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const ws = new WebSocket(URL)
let state = null
let started = false
let nightLocked = false
let dayLocked = false

ws.on('open', () => {
  console.log('Kreiram sobu…')
  ws.send(JSON.stringify({ type: 'create', name: 'AutoDomaćin' }))
})

ws.on('message', async (raw) => {
  let m
  try { m = JSON.parse(raw) } catch { return }
  if (m.type !== 'state') return
  state = m.state
  const n = state.players.length

  if (state.phase === 'lobby' && !started) {
    console.log(`[lobby] ${n} igrača. Čekam 10… (kod: ${state.code})`)
    if (n >= 10) {
      started = true
      console.log('[lobby] 10+ igrača — STARTUJEM IGRU!')
      ws.send(JSON.stringify({ type: 'action', action: 'start' }))
    }
  }

  // Resetuj zaključavanje kada faza PROMENI vrednost
  if (state.phase === 'night' && !nightLocked && started) {
    nightLocked = true
    dayLocked = false
    console.log('[night] Čekam 8s da igrači izaberu mete…')
    await sleep(8000)
    console.log('[night] ZAKLJUČAVAM NOĆ')
    ws.send(JSON.stringify({ type: 'action', action: 'lockNight' }))
  }

  if (state.phase === 'day' && !dayLocked && started) {
    dayLocked = true
    nightLocked = false
    console.log('[day] Čekam 20s za raspravu i glasanje…')
    await sleep(20000)
    console.log('[day] ZAKLJUČAVAM GLASANJE')
    ws.send(JSON.stringify({ type: 'action', action: 'lockDay' }))
  }

  if (state.phase === 'gameover') {
    console.log('[gameover]', state.winner?.text)
    console.log('Igra gotova. Auto-domaćin ostaje — možeš restartovati ili zatvoriti (Ctrl+C).')
  }
})

ws.on('error', (e) => console.log('Greška:', e.message))
console.log('Auto-domaćin radi. Otvori prozore sa kodom koji će se ispisati ispod.')
