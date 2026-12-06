let ctx = null
let master = null

function ensure() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    master = ctx.createGain()
    master.gain.value = 0.9
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function noiseBurst(dur, gainVal, filterFreq) {
  const c = ensure()
  const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = filterFreq
  const g = c.createGain()
  g.gain.setValueAtTime(gainVal, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur)
  src.connect(filter).connect(g).connect(master)
  src.start()
}

function tone(freq, dur, type = 'sine', gainVal = 0.3, when = 0, slideTo = null) {
  const c = ensure()
  const t0 = c.currentTime + when
  const osc = c.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.01)
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur)
  osc.connect(g).connect(master)
  osc.start(t0)
  osc.stop(t0 + dur + 0.05)
}

export const sound = {
  // Pucanj — oštar prasak + echo
  shot() {
    noiseBurst(0.25, 0.9, 1800)
    tone(160, 0.35, 'square', 0.4, 0, 40)
    tone(90, 0.5, 'triangle', 0.3, 0.05, 30)
  },
  // Otkucaj srca tokom noći
  heartbeat() {
    tone(55, 0.12, 'sine', 0.5)
    tone(48, 0.1, 'sine', 0.4, 0.18)
  },
  // Dodela uloge — misteriozni swish
  reveal() {
    tone(220, 0.4, 'triangle', 0.25, 0, 880)
    tone(330, 0.3, 'sine', 0.15, 0.1, 990)
  },
  // Eliminacija — gong
  gong() {
    tone(196, 1.2, 'sine', 0.5, 0, 98)
    tone(294, 1.0, 'sine', 0.25, 0.02, 147)
    tone(392, 0.8, 'sine', 0.15, 0.04, 196)
  },
  // Pobeda — fanfare
  fanfare() {
    const notes = [523, 659, 784, 1047]
    notes.forEach((n, i) => tone(n, 0.5, 'square', 0.25, i * 0.18))
    tone(1047, 0.8, 'triangle', 0.35, notes.length * 0.18)
  },
  // Klik na dugme
  click() {
    tone(880, 0.06, 'square', 0.15)
  },
  // Zvuk glasanja
  vote() {
    tone(660, 0.08, 'sine', 0.25)
    tone(990, 0.1, 'sine', 0.2, 0.06)
  },
}
