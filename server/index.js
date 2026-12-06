import express from 'express'
import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import { WebSocketServer } from 'ws'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 8787

const app = express()
const server = http.createServer(app)
const wss = new WebSocketServer({ server })

// ============ Stanje ============
const rooms = new Map() // code -> room

const ROLES = ['mafia', 'detective', 'doctor', 'citizen']
const ROLE_META = {
  mafia: { name: 'Mafija', color: '#e63946', icon: '🔫', desc: 'Noću biraš žrtvu. U timu si sa ostalim mafijašima — ubijte sve građane.' },
  detective: { name: 'Detektiv', color: '#7fd4c1', icon: '🕵️', desc: 'Noću istražuješ jednog igrača i saznaš da li je mafija.' },
  doctor: { name: 'Doktor', color: '#f2c14e', icon: '💉', desc: 'Noću biraš koga ćeš spasiti od mafije.' },
  citizen: { name: 'Građanin', color: '#b3a8a4', icon: '👤', desc: 'Nemaš posebnu moć. Danom glasaš i pomažeš gradu.' },
}

function mafiaCountFor(n) {
  if (n >= 17) return 4
  if (n >= 13) return 3
  return 2
}

function createRoom(code) {
  return {
    code,
    hostId: null,
    players: new Map(), // id -> {id,name,role,alive,connected,lastSeen}
    phase: 'lobby', // lobby | roleReveal | night | announcement | day | gameover
    night: null, // { mafiaTargets:{}, doctorTarget, detectiveTarget, locked }
    day: null, // { votes:{}, locked }
    lastVictim: null, // id ili null (pokušaj)
    winner: null,
    log: [],
    seq: 0,
    nightNum: 0,
  }
}

function addLog(room, msg) {
  room.log.push({ msg, at: Date.now() })
  if (room.log.length > 60) room.log.shift()
}

// ============ Pomocne ============
function shuffle(a) {
  const arr = [...a]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function playerList(room) {
  return [...room.players.values()].map((p) => ({ id: p.id, name: p.name, alive: p.alive }))
}

function aliveCount(room) {
  return [...room.players.values()].filter((p) => p.alive).length
}

function aliveMafia(room) {
  return [...room.players.values()].filter((p) => p.alive && p.role === 'mafia').length
}

function aliveNonMafia(room) {
  return [...room.players.values()].filter((p) => p.alive && p.role !== 'mafia').length
}

function alivePlayers(room) {
  return [...room.players.values()].filter((p) => p.alive)
}

function checkWin(room) {
  const m = aliveMafia(room)
  const o = aliveNonMafia(room)
  if (m === 0) return { team: 'citizen', text: 'Građani su pobedili! Sva mafija je razotkrivena.' }
  if (m >= o) return { team: 'mafia', text: 'Mafija je pobedila! Preuzeli su vlast.' }
  return null
}

// ============ Privatno/javno stanje ============
function publicState(room) {
  const w = checkWin(room)
  return {
    code: room.code,
    phase: room.phase,
    players: playerList(room),
    hostId: room.hostId,
    lastVictim: room.lastVictim
      ? { id: room.lastVictim, name: room.players.get(room.lastVictim)?.name }
      : null,
    victimKilled: room.lastVictim ? !room.night?.saved : false,
    winner: w,
    night: room.night
      ? {
          locked: room.night.locked,
          mafiaReady: room.night.locked || Object.keys(room.night.mafiaTargets).length >= aliveMafia(room),
        }
      : null,
    day: room.day ? { locked: room.day.locked } : null,
    log: room.log.slice(-10),
    seq: room.seq,
    nightNum: room.nightNum || 1,
  }
}

function privateState(room, p) {
  const st = publicState(room)
  return {
    ...st,
    me: {
      id: p.id,
      name: p.name,
      alive: p.alive,
      role: p.role,
      roleMeta: p.role ? ROLE_META[p.role] : null,
    },
    isHost: p.id === room.hostId,
    // Detektiv vidi rezultate svojih istraga
    detectiveInfo: p.role === 'detective' && room.night?.detectiveResult ? room.night.detectiveResult : null,
    // Mafija vidi svoje kolege
    mafiaTeam: p.role === 'mafia' ? [...room.players.values()].filter((q) => q.role === 'mafia').map((q) => ({ id: q.id, name: q.name })) : null,
    // Rezultati noćnog glasanja (javno, posle rezolucije)
    nightResult: room.night ? { target: room.night.target, saved: room.night.saved } : null,
  }
}

function broadcast(room) {
  room.seq++
  for (const p of room.players.values()) {
    if (p.ws && p.ws.readyState === 1) {
      p.ws.send(JSON.stringify({ type: 'state', state: privateState(room, p) }))
    }
  }
}

// ============ Faze igre ============
function startRoles(room) {
  const ps = [...room.players.values()]
  const n = ps.length
  const mafias = mafiaCountFor(n)
  const roles = shuffle([
    ...Array(mafias).fill('mafia'),
    'detective',
    'doctor',
    ...Array(n - mafias - 2).fill('citizen'),
  ])
  ps.forEach((p, i) => {
    p.role = roles[i]
    p.alive = true
  })
  room.phase = 'roleReveal'
  room.night = null
  room.day = null
  room.lastVictim = null
  room.winner = null
  addLog(room, 'Uloge su podeljene. Svi pogledajte svoju kartu.')
  broadcast(room)

  // Posle 10s automatski počinje noć
  setTimeout(() => {
    if (room.phase === 'roleReveal') startNight(room)
  }, 10000)
}

function startNight(room) {
  room.nightNum = (room.nightNum || 0) + 1
  room.phase = 'night'
  room.night = {
    mafiaTargets: {},
    doctorTarget: null,
    detectiveTarget: null,
    detectiveResult: null,
    target: null,
    saved: false,
    locked: false,
  }
  room.day = null
  room.lastVictim = null
  addLog(room, 'Pada noć. Mafija, doktor i detektiv biraju.')
  broadcast(room)
}

function resolveNight(room) {
  const nt = room.night
  // Mafija target — većina glasova
  const counts = {}
  for (const id of Object.values(nt.mafiaTargets)) counts[id] = (counts[id] || 0) + 1
  let target = null
  let best = 0
  for (const [id, c] of Object.entries(counts)) {
    if (c > best) { best = c; target = id }
  }
  nt.target = target
  nt.saved = target && nt.doctorTarget === target

  room.phase = 'announcement'
  room.lastVictim = target
  if (target) {
    const victim = room.players.get(target)
    if (!nt.saved) {
      victim.alive = false
      addLog(room, `🔫 Pucanj! ${victim.name} je ubijen.`)
    } else {
      addLog(room, `💉 Doktor je spasio ${victim.name}. Bio je to samo pokušaj ubistva.`)
    }
  } else {
    addLog(room, 'Mafija nije uspela da izabere metu. Noć je prošla bez žrtve.')
  }
  broadcast(room)

  // Posle announcement pauze -> dan ili gameover
  setTimeout(() => {
    if (checkWin(room)) {
      room.phase = 'gameover'
      room.winner = checkWin(room)
      addLog(room, room.winner.text)
      broadcast(room)
    } else {
      startDay(room)
    }
  }, 6000)
}

function startDay(room) {
  room.phase = 'day'
  room.day = { votes: {}, locked: false }
  addLog(room, 'Svice zora. Vreme je za razgovor i glasanje.')
  broadcast(room)
}

function resolveDay(room) {
  const counts = {}
  for (const id of Object.values(room.day.votes)) counts[id] = (counts[id] || 0) + 1
  let target = null
  let best = 0
  let tie = false
  for (const [id, c] of Object.entries(counts)) {
    if (c > best) { best = c; target = id; tie = false }
    else if (c === best) tie = true
  }
  if (tie) target = null
  if (target) {
    const t = room.players.get(target)
    t.alive = false
    addLog(room, `🗳️ Grad je izglasao: ${t.name} je izbačen.`)
  } else {
    addLog(room, '🗳️ Glasovi su bili izjednačeni. Niko nije izbačen.')
  }
  room.phase = 'announcement'
  room.lastVictim = target
  broadcast(room)

  setTimeout(() => {
    if (checkWin(room)) {
      room.phase = 'gameover'
      room.winner = checkWin(room)
      addLog(room, room.winner.text)
      broadcast(room)
    } else {
      startNight(room)
    }
  }, 5000)
}

function handleAction(room, p, msg) {
  if (msg.action === 'start' && room.phase === 'lobby' && p.id === room.hostId) {
    if (room.players.size >= 10) startRoles(room)
    return
  }

  if (msg.action === 'pick' && room.phase === 'night' && p.alive) {
    const nt = room.night
    if (nt.locked) return
    const t = room.players.get(msg.targetId)
    if (!t || !t.alive) return

    if (p.role === 'mafia') {
      // Ne sme da cilja kolegu mafijaša
      if (t.role === 'mafia') return
      nt.mafiaTargets[p.id] = msg.targetId
    } else if (p.role === 'doctor') {
      nt.doctorTarget = msg.targetId
    } else if (p.role === 'detective') {
      nt.detectiveTarget = msg.targetId
      nt.detectiveResult = { id: msg.targetId, isMafia: t.role === 'mafia' }
    }
    broadcast(room)
  }

  if (msg.action === 'lockNight' && room.phase === 'night' && p.id === room.hostId) {
    room.night.locked = true
    resolveNight(room)
  }

  if (msg.action === 'vote' && room.phase === 'day' && p.alive) {
    if (room.day.locked) return
    const t = room.players.get(msg.targetId)
    if (!t || !t.alive) return
    room.day.votes[p.id] = msg.targetId
    broadcast(room)
  }

  if (msg.action === 'lockDay' && room.phase === 'day' && p.id === room.hostId) {
    room.day.locked = true
    resolveDay(room)
  }

  if (msg.action === 'chat' && (room.phase === 'day' || room.phase === 'announcement')) {
    const text = String(msg.text || '').slice(0, 200)
    if (!text.trim()) return
    addLog(room, `${p.name}: ${text}`)
    broadcast(room)
  }

  if (msg.action === 'restart' && p.id === room.hostId && room.phase === 'gameover') {
    for (const q of room.players.values()) {
      q.role = null
      q.alive = true
    }
    room.phase = 'lobby'
    room.winner = null
    room.night = null
    room.day = null
    room.lastVictim = null
    room.log = []
    addLog(room, 'Nova igra. Čekamo da domaćin startuje.')
    broadcast(room)
  }
}

// ============ WebSocket ============
wss.on('connection', (ws) => {
  ws.playerId = null
  ws.roomCode = null

  ws.on('message', (raw) => {
    let msg
    try { msg = JSON.parse(raw) } catch { return }

    if (msg.type === 'create') {
      const name = String(msg.name || '').trim().slice(0, 20)
      if (!name) return
      let code
      do { code = String(Math.floor(1000 + Math.random() * 9000)) } while (rooms.has(code))
      const room = createRoom(code)
      const id = 'p' + Math.random().toString(36).slice(2, 10)
      const p = { id, name, role: null, alive: true, ws, connected: true }
      room.players.set(id, p)
      room.hostId = id
      rooms.set(code, room)
      ws.playerId = id
      ws.roomCode = code
      addLog(room, `${name} je kreirao sobu.`)
      broadcast(room)
      return
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '').trim()
      const name = String(msg.name || '').trim().slice(0, 20)
      const room = rooms.get(code)
      if (!room || !name) {
        ws.send(JSON.stringify({ type: 'error', error: 'Soba ne postoji. Proveri kod.' }))
        return
      }
      // Reconnect po imenu
      let p = [...room.players.values()].find((q) => q.name.toLowerCase() === name.toLowerCase() && !q.ws)
      if (p) {
        p.ws = ws
        p.connected = true
      } else {
        p = { id: 'p' + Math.random().toString(36).slice(2, 10), name, role: null, alive: true, ws, connected: true }
        room.players.set(p.id, p)
        addLog(room, `${name} se pridružio.`)
      }
      ws.playerId = p.id
      ws.roomCode = code
      broadcast(room)
      return
    }

    if (msg.type === 'action') {
      const room = rooms.get(ws.roomCode)
      const p = room?.players.get(ws.playerId)
      if (room && p) handleAction(room, p, msg)
    }
  })

  ws.on('close', () => {
    const room = rooms.get(ws.roomCode)
    if (!room) return
    const p = room.players.get(ws.playerId)
    if (p) {
      p.ws = null
      p.connected = false
      if (room.phase === 'lobby') {
        room.players.delete(ws.playerId)
        addLog(room, `${p.name} je napustio.`)
        if (p.id === room.hostId) {
          const next = [...room.players.values()][0]
          if (next) { room.hostId = next.id; addLog(room, `${next.name} je sada domaćin.`) }
          else { rooms.delete(room.code); return }
        }
      }
      broadcast(room)
    }
  })
})

// ============ Serviranje frontenda ============
const dist = path.join(__dirname, '..', 'dist')
app.use(express.static(dist))
app.get('*', (req, res) => {
  res.sendFile(path.join(dist, 'index.html'))
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  🎭 Mafija — Momčadija server radi na http://0.0.0.0:${PORT}`)
  console.log(`  👉 Na telefonima otvori: http://<IP-domaćina>:${PORT}\n`)
})
