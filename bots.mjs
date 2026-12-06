// bots.mjs — dodaje 9 test igrača (botova) u postojeću sobu.
// Botovi se automatski prijavljuju i igraju (biraju mete noću, glasaju danju).
//
// Upotreba:  node bots.mjs KOD_SOBE
// Primer:    node bots.mjs 1234

import WebSocket from 'ws'

const code = process.argv[2]
if (!code) {
  console.log('Upotreba: node bots.mjs KOD_SOBE')
  console.log('Primer:   node bots.mjs 1234')
  console.log('Kod sobe dobiješ kada klikneš "Napravi sobu" u browseru.')
  process.exit(1)
}

const URL = 'ws://localhost:8787/ws'
const BOT_NAMES = ['Bata', 'Caki', 'Dule', 'Fica', 'Gile', 'Jole', 'Kile', 'Lale', 'Mocika']

const bots = []

for (const name of BOT_NAMES) {
  const ws = new WebSocket(URL)
  const bot = { name, ws, picked: false, voted: false, lastPhase: null }
  bots.push(bot)

  ws.on('open', () => {
    ws.send(JSON.stringify({ type: 'join', name, code }))
    console.log(`[bot] ${name} se prijavio u sobu ${code}`)
  })

  ws.on('message', (raw) => {
    let m
    try { m = JSON.parse(raw) } catch { return }
    if (m.type !== 'state') return
    const st = m.state
    const me = st.me

    // Resetuj akcije kada se faza promeni
    if (st.phase !== bot.lastPhase) {
      bot.lastPhase = st.phase
      bot.picked = false
      bot.voted = false
    }

    // NOC: mafija/doktor/detektiv biraju metu
    if (st.phase === 'night' && me.alive && !bot.picked) {
      const alive = st.players.filter((p) => p.alive)
      let targetId = null
      if (me.role === 'mafia') {
        const mafiaIds = new Set((st.mafiaTeam || []).map((x) => x.id))
        const cand = alive.find((p) => p.id !== me.id && !mafiaIds.has(p.id))
        targetId = cand?.id
      } else if (me.role === 'doctor' || me.role === 'detective') {
        const cand = alive.filter((p) => p.id !== me.id)
        targetId = cand[Math.floor(Math.random() * cand.length)]?.id
      }
      if (targetId) {
        ws.send(JSON.stringify({ type: 'action', action: 'pick', targetId }))
        bot.picked = true
        console.log(`[bot] ${name} (${me.role}) je izabrao metu`)
      }
    }

    // DAN: svi živi botovi glasaju istog živog igrača (ne domaćina, ne sebe)
    if (st.phase === 'day' && me.alive && !bot.voted) {
      const alive = st.players.filter((p) => p.alive && p.id !== me.id && p.id !== st.hostId)
      const targetId = alive[0]?.id
      if (targetId) {
        ws.send(JSON.stringify({ type: 'action', action: 'vote', targetId }))
        bot.voted = true
        console.log(`[bot] ${name} glasa za ${alive[0].name}`)
      }
    }
  })

  ws.on('close', () => console.log(`[bot] ${name} — veza zatvorena`))
  ws.on('error', (e) => console.log(`[bot] ${name} greška: ${e.message}`))
}

console.log(`Dodajem ${BOT_NAMES.length} botova u sobu ${code}...`)
console.log('Otvori browser, napravi sobu i sačekaj — botovi ulaze sami.')
