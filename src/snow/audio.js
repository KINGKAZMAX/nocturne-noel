import { speakAnimalese } from './animalese'

class SnowAudio {
  constructor() {
    this.ctx = null
    this.muted = false
    this.lastStepAt = 0
  }

  ensure() {
    if (this.muted || typeof window === 'undefined') return null
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext
        if (!AC) return null
        this.ctx = new AC()
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {})
      }
      return this.ctx
    } catch {
      return null
    }
  }

  setMuted(m) {
    this.muted = m
  }

  playStep(sprint = false) {
    const now = performance.now()
    const minGap = sprint ? 210 : 310
    if (now - this.lastStepAt < minGap) return
    this.lastStepAt = now
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const dur = 0.065
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.42))
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = sprint ? 1650 + Math.random() * 350 : 1200 + Math.random() * 300
    filter.Q.value = 1.6
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(sprint ? 0.08 : 0.045, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    src.start(t)
  }

  playThrow(charge = 0) {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(280 + charge * 120, t)
    osc.frequency.exponentialRampToValueAtTime(620 + charge * 180, t + 0.08)
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.16)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.09, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.2)
  }

  playHit(mega = false, combo = 1) {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const dur = mega ? 0.18 : 0.11
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.28))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = mega ? 950 : 1400
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(mega ? 0.22 : 0.14, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur)
    noise.connect(lp)
    lp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(t)

    // Cheerful pop chime rising along a major scale with combo!
    const c = Math.max(1, Math.min(8, Math.floor(combo || 1)))
    const semis = [0, 2, 4, 5, 7, 9, 11, 12]
    const mul = Math.pow(2, semis[c - 1] / 12)
    const baseFreq = (mega ? 660 : 520) * mul

    const chord = c >= 3 ? [1, 1.25, 1.5] : c === 2 ? [1, 1.25] : [1]
    chord.forEach((ratio, idx) => {
      const start = t + idx * 0.03
      const osc = ctx.createOscillator()
      osc.type = idx === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(baseFreq * ratio, start)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 1.42, start + 0.09)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.001, start)
      og.gain.exponentialRampToValueAtTime(idx === 0 ? 0.085 : 0.055, start + 0.012)
      og.gain.exponentialRampToValueAtTime(0.001, start + 0.16)
      osc.connect(og)
      og.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.18)
    })
  }

  playJump() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(220, t)
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.075, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.16)
  }

  playStack(complete = false) {
    const ctx = this.ensure()
    if (!ctx) return
    const notes = complete ? [523, 659, 784, 1046] : [392, 523]
    notes.forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.075
      const osc = ctx.createOscillator()
      osc.type = complete ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(f, t)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.001, t + (complete ? 0.55 : 0.25))
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + (complete ? 0.6 : 0.3))
    })
  }

  playEmote() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const pops = [
      { delay: 0, from: 480, to: 920, dur: 0.075, vol: 0.085 },
      { delay: 0.055, from: 760, to: 1180, dur: 0.09, vol: 0.06 },
    ]
    for (const p of pops) {
      const start = t + p.delay
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(p.from, start)
      osc.frequency.exponentialRampToValueAtTime(p.to, start + p.dur * 0.75)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, start)
      g.gain.exponentialRampToValueAtTime(p.vol, start + 0.012)
      g.gain.exponentialRampToValueAtTime(0.001, start + p.dur)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + p.dur + 0.02)
    }
  }

  playVictory() {
    const ctx = this.ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, idx) => {
      const t = now + idx * 0.055
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, t)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.62)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.66)

      // Delicate bell overtone
      const bell = ctx.createOscillator()
      bell.type = 'sine'
      bell.frequency.setValueAtTime(f * 2, t)
      const bg = ctx.createGain()
      bg.gain.setValueAtTime(0.001, t)
      bg.gain.exponentialRampToValueAtTime(0.032, t + 0.01)
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.42)
      bell.connect(bg)
      bg.connect(ctx.destination)
      bell.start(t)
      bell.stop(t + 0.46)
    })

    // Crisp sleigh-bell shimmer
    const shimStart = now + 0.22
    const dur = 0.28
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.32))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 5200
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.001, shimStart)
    ng.gain.exponentialRampToValueAtTime(0.035, shimStart + 0.015)
    ng.gain.exponentialRampToValueAtTime(0.001, shimStart + dur)
    noise.connect(hp)
    hp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(shimStart)
  }

  playKnockdown(mega = false) {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    // Heavy punchy sub-bass thump
    const sub = ctx.createOscillator()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(mega ? 150 : 128, t)
    sub.frequency.exponentialRampToValueAtTime(38, t + 0.24)
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(mega ? 0.28 : 0.2, t)
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    sub.connect(sg)
    sg.connect(ctx.destination)
    sub.start(t)
    sub.stop(t + 0.28)

    // Muffled snow impact fwoomp
    const dur = mega ? 0.24 : 0.16
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.3))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = mega ? 680 : 880
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(mega ? 0.26 : 0.18, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur)
    noise.connect(lp)
    lp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(t)

    // Playful dizzy descending warble
    const w = ctx.createOscillator()
    w.type = 'triangle'
    w.frequency.setValueAtTime(mega ? 620 : 520, t + 0.05)
    w.frequency.exponentialRampToValueAtTime(210, t + 0.34)
    const wg = ctx.createGain()
    wg.gain.setValueAtTime(0.001, t + 0.04)
    wg.gain.exponentialRampToValueAtTime(0.075, t + 0.08)
    wg.gain.exponentialRampToValueAtTime(0.001, t + 0.36)
    w.connect(wg)
    wg.connect(ctx.destination)
    w.start(t + 0.04)
    w.stop(t + 0.38)
  }

  playBodyLand(hard = false) {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const dur = hard ? 0.16 : 0.1
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.36))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = hard ? 520 : 760
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(hard ? 0.22 : 0.09, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur)
    noise.connect(lp)
    lp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(t)
    if (hard) {
      const th = ctx.createOscillator()
      th.type = 'sine'
      th.frequency.setValueAtTime(92, t)
      th.frequency.exponentialRampToValueAtTime(34, t + 0.14)
      const tg = ctx.createGain()
      tg.gain.setValueAtTime(0.16, t)
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
      th.connect(tg)
      tg.connect(ctx.destination)
      th.start(t)
      th.stop(t + 0.17)
    }
  }

  playBounce() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(210, t)
    osc.frequency.exponentialRampToValueAtTime(490, t + 0.09)
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.18)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.09, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.22)
  }

  playTrainBump() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    ;[392, 493.88].forEach((freq) => {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, t)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1100
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.025)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.36)
    })
    this.playKnockdown(true)
  }

  _noiseBurst(ctx, startTime, dur, { type = 'bandpass', freq = 1200, freqEnd = null, q = 1.2, vol = 0.1, decay = 0.32 } = {}) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * decay))
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(freq, startTime)
    if (freqEnd != null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + dur)
    }
    filter.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(Math.max(0.001, vol), startTime)
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur)
    src.connect(filter)
    filter.connect(g)
    g.connect(ctx.destination)
    src.start(startTime)
  }

  _tone(ctx, startTime, { type = 'sine', freq = 440, freqEnd = null, vol = 0.08, attack = 0.01, dur = 0.18 } = {}) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, startTime)
    if (freqEnd != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + dur)
    }
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.001, startTime)
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), startTime + Math.min(attack, dur * 0.45))
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(startTime)
    osc.stop(startTime + dur + 0.025)
  }

  /** Cheerful Animal Crossing two-note marimba/bell chime (C6 -> G6). */
  playPickup() {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      const notes = [
        { freq: 1046.5, delay: 0, dur: 0.18, vol: 0.11 }, // C6
        { freq: 1567.98, delay: 0.085, dur: 0.28, vol: 0.1 }, // G6
      ]
      for (const n of notes) {
        const s = t + n.delay
        // Warm woody marimba body
        this._tone(ctx, s, { type: 'triangle', freq: n.freq, vol: n.vol, attack: 0.008, dur: n.dur })
        // Bright bell sparkle overtone
        this._tone(ctx, s, { type: 'sine', freq: n.freq * 2, vol: n.vol * 0.34, attack: 0.006, dur: n.dur * 0.72 })
      }
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Distinct playful sound effect per character skill. */
  playSkill(skillId) {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      switch (skillId) {
        case 'dash':
          this._noiseBurst(ctx, t, 0.2, { type: 'bandpass', freq: 620, freqEnd: 2600, q: 1.4, vol: 0.12, decay: 0.45 })
          this._tone(ctx, t, { type: 'sine', freq: 420, freqEnd: 980, vol: 0.08, attack: 0.015, dur: 0.17 })
          break

        case 'heal':
          ;[698.46, 880, 1046.5, 1396.91].forEach((freq, i) => {
            const s = t + i * 0.06
            this._tone(ctx, s, { type: 'triangle', freq, vol: 0.075, attack: 0.014, dur: 0.34 })
            this._tone(ctx, s, { type: 'sine', freq: freq * 2, vol: 0.03, attack: 0.01, dur: 0.24 })
          })
          break

        case 'nova':
          this._noiseBurst(ctx, t, 0.28, { type: 'highpass', freq: 2400, freqEnd: 5200, q: 1.0, vol: 0.085, decay: 0.35 })
          this._tone(ctx, t, { type: 'triangle', freq: 1174.66, freqEnd: 587.33, vol: 0.09, attack: 0.008, dur: 0.24 })
          this._tone(ctx, t + 0.03, { type: 'sine', freq: 1760, vol: 0.055, attack: 0.01, dur: 0.36 })
          this._tone(ctx, t + 0.05, { type: 'sine', freq: 2637.02, vol: 0.038, attack: 0.01, dur: 0.32 })
          break

        case 'star-rain':
          ;[2349.32, 2093, 1760, 1567.98, 1318.51].forEach((freq, i) => {
            const s = t + i * 0.058
            this._tone(ctx, s, { type: 'sine', freq, freqEnd: freq * 0.94, vol: 0.062, attack: 0.008, dur: 0.26 })
            this._tone(ctx, s, { type: 'triangle', freq: freq * 1.5, vol: 0.022, attack: 0.006, dur: 0.14 })
          })
          break

        case 'shield':
          ;[698.46, 1046.5, 1567.98].forEach((freq, i) => {
            const s = t + i * 0.028
            this._tone(ctx, s, { type: 'sine', freq, vol: 0.065, attack: 0.035, dur: 0.44 })
          })
          this._noiseBurst(ctx, t, 0.22, { type: 'highpass', freq: 4400, q: 0.8, vol: 0.032, decay: 0.4 })
          break

        case 'giant-ball':
          this._tone(ctx, t, { type: 'triangle', freq: 120, freqEnd: 340, vol: 0.13, attack: 0.025, dur: 0.26 })
          this._tone(ctx, t + 0.05, { type: 'sine', freq: 240, freqEnd: 520, vol: 0.07, attack: 0.02, dur: 0.22 })
          this._noiseBurst(ctx, t, 0.24, { type: 'lowpass', freq: 520, freqEnd: 920, q: 1.0, vol: 0.12, decay: 0.48 })
          break

        case 'blink':
          this._tone(ctx, t, { type: 'sine', freq: 520, freqEnd: 1520, vol: 0.09, attack: 0.008, dur: 0.11 })
          this._tone(ctx, t + 0.065, { type: 'triangle', freq: 1760, vol: 0.075, attack: 0.006, dur: 0.2 })
          this._noiseBurst(ctx, t + 0.01, 0.1, { type: 'highpass', freq: 3800, q: 1.2, vol: 0.045, decay: 0.3 })
          break

        case 'slam':
          this._tone(ctx, t, { type: 'sine', freq: 170, freqEnd: 42, vol: 0.24, attack: 0.008, dur: 0.26 })
          this._noiseBurst(ctx, t, 0.24, { type: 'lowpass', freq: 720, freqEnd: 260, q: 0.9, vol: 0.2, decay: 0.32 })
          this._tone(ctx, t + 0.015, { type: 'triangle', freq: 520, freqEnd: 220, vol: 0.08, attack: 0.008, dur: 0.16 })
          break

        default:
          this._tone(ctx, t, { type: 'triangle', freq: 660, freqEnd: 990, vol: 0.08, attack: 0.01, dur: 0.18 })
          break
      }
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Punchy tactile weapon hit SFX by weapon kind. */
  playWeaponHit(kind) {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      switch (kind) {
        case 'melee':
          // Woody thwack + cheerful festive bell
          this._tone(ctx, t, { type: 'triangle', freq: 260, freqEnd: 92, vol: 0.17, attack: 0.005, dur: 0.11 })
          this._noiseBurst(ctx, t, 0.09, { type: 'bandpass', freq: 920, q: 1.8, vol: 0.14, decay: 0.26 })
          this._tone(ctx, t + 0.01, { type: 'sine', freq: 1396.91, vol: 0.075, attack: 0.006, dur: 0.26 })
          this._tone(ctx, t + 0.01, { type: 'sine', freq: 2793.83, vol: 0.028, attack: 0.005, dur: 0.18 })
          break

        case 'spread':
          // Crystalline chime pew
          this._tone(ctx, t, { type: 'triangle', freq: 1480, freqEnd: 790, vol: 0.078, attack: 0.005, dur: 0.13 })
          this._tone(ctx, t + 0.02, { type: 'sine', freq: 1960, freqEnd: 1120, vol: 0.055, attack: 0.005, dur: 0.15 })
          this._noiseBurst(ctx, t, 0.08, { type: 'highpass', freq: 4200, q: 1.1, vol: 0.05, decay: 0.28 })
          break

        case 'cannon':
          // Deep confetti boom
          this._tone(ctx, t, { type: 'sine', freq: 148, freqEnd: 36, vol: 0.26, attack: 0.006, dur: 0.26 })
          this._noiseBurst(ctx, t, 0.24, { type: 'lowpass', freq: 980, freqEnd: 280, q: 0.8, vol: 0.2, decay: 0.34 })
          ;[0.03, 0.065, 0.1].forEach((delay, idx) => {
            this._tone(ctx, t + delay, { type: 'sine', freq: 1100 + idx * 320, vol: 0.032, attack: 0.004, dur: 0.09 })
          })
          break

        case 'bomb':
          // Sparkly festive blast
          this._tone(ctx, t, { type: 'sine', freq: 162, freqEnd: 38, vol: 0.25, attack: 0.006, dur: 0.3 })
          this._noiseBurst(ctx, t, 0.3, { type: 'lowpass', freq: 1600, freqEnd: 360, q: 0.7, vol: 0.22, decay: 0.33 })
          ;[1318.5, 1760, 2093, 2637.02].forEach((freq, idx) => {
            this._tone(ctx, t + 0.035 + idx * 0.032, { type: 'sine', freq, vol: 0.042, attack: 0.005, dur: 0.22 })
          })
          break

        default:
          this._tone(ctx, t, { type: 'triangle', freq: 320, freqEnd: 120, vol: 0.14, attack: 0.006, dur: 0.12 })
          this._tone(ctx, t + 0.01, { type: 'sine', freq: 1174.66, vol: 0.05, attack: 0.006, dur: 0.16 })
          break
      }
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Hilarious descending cartoon slide + soft blizzard puff on KO. */
  playKo() {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(980, t)
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.12)
      osc.frequency.exponentialRampToValueAtTime(360, t + 0.28)
      osc.frequency.exponentialRampToValueAtTime(175, t + 0.46)

      // Subtle cartoon slide wobble
      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 14
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 26
      lfo.connect(lfoGain)
      lfoGain.connect(osc.frequency)

      const g = ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.018)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.48)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      lfo.start(t)
      osc.stop(t + 0.5)
      lfo.stop(t + 0.5)

      // Comical soft bottom boop
      this._tone(ctx, t + 0.41, { type: 'sine', freq: 190, freqEnd: 105, vol: 0.09, attack: 0.01, dur: 0.14 })
      // Soft blizzard puff
      this._noiseBurst(ctx, t + 0.18, 0.36, { type: 'lowpass', freq: 1150, freqEnd: 320, q: 0.8, vol: 0.12, decay: 0.38 })
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Chunky giant snowball bowling crunch + bass thump. */
  playSteamroll() {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      // Heavy bowling bass thump
      this._tone(ctx, t, { type: 'sine', freq: 118, freqEnd: 32, vol: 0.28, attack: 0.008, dur: 0.28 })
      // Chunky snow crunch bursts
      this._noiseBurst(ctx, t, 0.26, { type: 'lowpass', freq: 680, freqEnd: 240, q: 1.0, vol: 0.24, decay: 0.34 })
      this._noiseBurst(ctx, t + 0.06, 0.16, { type: 'bandpass', freq: 1350, q: 1.5, vol: 0.11, decay: 0.28 })
      // Playful bowling-pin wood/bell clack
      this._tone(ctx, t + 0.025, { type: 'triangle', freq: 784, freqEnd: 520, vol: 0.075, attack: 0.005, dur: 0.11 })
      this._tone(ctx, t + 0.06, { type: 'sine', freq: 1046.5, freqEnd: 784, vol: 0.06, attack: 0.005, dur: 0.13 })
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Bubbly Animal Crossing–style villager chatter. */
  playAnimalese(text, pitch = 1.05) {
    try {
      speakAnimalese(text, { ctx: this.ensure(), pitch, muted: this.muted })
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Playful transformation poof when entering or leaving snowman disguise. */
  playDisguise(entering = true) {
    try {
      const ctx = this.ensure()
      if (!ctx) return
      const t = ctx.currentTime
      if (entering) {
        this._noiseBurst(ctx, t, 0.22, { type: 'bandpass', freq: 1750, freqEnd: 520, q: 1.3, vol: 0.13, decay: 0.36 })
        this._noiseBurst(ctx, t + 0.02, 0.22, { type: 'highpass', freq: 3800, q: 0.9, vol: 0.042, decay: 0.34 })
        ;[1318.51, 1046.5, 783.99, 587.33].forEach((freq, i) => {
          const s = t + i * 0.042
          this._tone(ctx, s, { type: 'triangle', freq, vol: 0.065, attack: 0.008, dur: 0.2 })
          this._tone(ctx, s, { type: 'sine', freq: freq * 2, vol: 0.024, attack: 0.006, dur: 0.15 })
        })
        this._tone(ctx, t + 0.17, { type: 'sine', freq: 360, freqEnd: 240, vol: 0.075, attack: 0.008, dur: 0.11 })
      } else {
        this._noiseBurst(ctx, t, 0.2, { type: 'bandpass', freq: 720, freqEnd: 2700, q: 1.3, vol: 0.14, decay: 0.38 })
        this._noiseBurst(ctx, t + 0.015, 0.22, { type: 'highpass', freq: 4200, q: 0.9, vol: 0.052, decay: 0.34 })
        ;[587.33, 783.99, 1046.5, 1318.51, 1567.98].forEach((freq, i) => {
          const s = t + i * 0.038
          this._tone(ctx, s, { type: 'triangle', freq, vol: 0.068, attack: 0.007, dur: 0.22 })
          this._tone(ctx, s, { type: 'sine', freq: freq * 2, vol: 0.028, attack: 0.005, dur: 0.16 })
        })
      }
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Sneaky spring jump + punchy surprise chime when popping out of disguise. */
  playAmbush() {
    try {
      const ctx = this.ensure()
      if (!ctx) return
      const t = ctx.currentTime

      // Bouncy sneaky spring jump
      const spring = ctx.createOscillator()
      spring.type = 'triangle'
      spring.frequency.setValueAtTime(190, t)
      spring.frequency.exponentialRampToValueAtTime(740, t + 0.14)
      spring.frequency.exponentialRampToValueAtTime(520, t + 0.22)
      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 24
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 34
      lfo.connect(lfoGain)
      lfoGain.connect(spring.frequency)
      const sg = ctx.createGain()
      sg.gain.setValueAtTime(0.001, t)
      sg.gain.exponentialRampToValueAtTime(0.11, t + 0.012)
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
      spring.connect(sg)
      sg.connect(ctx.destination)
      spring.start(t)
      lfo.start(t)
      spring.stop(t + 0.26)
      lfo.stop(t + 0.26)

      // Snow burst pop
      this._noiseBurst(ctx, t, 0.14, { type: 'bandpass', freq: 920, freqEnd: 2450, q: 1.4, vol: 0.14, decay: 0.34 })

      // Punchy surprise chime ("ta-da!")
      ;[
        { freq: 783.99, delay: 0.055, vol: 0.095, dur: 0.2 },
        { freq: 1174.66, delay: 0.085, vol: 0.085, dur: 0.26 },
        { freq: 1567.98, delay: 0.115, vol: 0.095, dur: 0.34 },
      ].forEach((n) => {
        const s = t + n.delay
        this._tone(ctx, s, { type: 'triangle', freq: n.freq, vol: n.vol, attack: 0.006, dur: n.dur })
        this._tone(ctx, s, { type: 'sine', freq: n.freq * 2, vol: n.vol * 0.36, attack: 0.005, dur: n.dur * 0.72 })
      })
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Cheerful ascending marimba/bell pop rising along a major scale as snowballs stack 1..7. */
  playStackBall(stackCount = 1) {
    try {
      const ctx = this.ensure()
      if (!ctx) return
      const t = ctx.currentTime
      const idx = Math.max(0, Math.min(6, Math.floor(Number(stackCount) || 1) - 1))
      const semis = [0, 2, 4, 5, 7, 9, 11]
      const freq = 523.25 * Math.pow(2, semis[idx] / 12)

      // Warm woody marimba body
      this._tone(ctx, t, { type: 'triangle', freq, vol: 0.11, attack: 0.006, dur: 0.22 })
      // Bright bell overtone
      this._tone(ctx, t, { type: 'sine', freq: freq * 2, vol: 0.048, attack: 0.005, dur: 0.26 })
      // Tiny soft snow pat
      this._noiseBurst(ctx, t, 0.06, { type: 'bandpass', freq: 1080 + idx * 140, q: 1.8, vol: 0.045, decay: 0.3 })

      // Sparkling tonic resolution sparkle when reaching max stack (7)
      if (idx === 6) {
        this._tone(ctx, t + 0.06, { type: 'triangle', freq: 1046.5, vol: 0.1, attack: 0.007, dur: 0.38 })
        this._tone(ctx, t + 0.06, { type: 'sine', freq: 2093, vol: 0.045, attack: 0.006, dur: 0.32 })
      }
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }

  /** Cute tiny wooden/bell click when toggling a snowman decoration. */
  playDeco() {
    try {
      const ctx = this.ensure()
      if (!ctx) return
      const t = ctx.currentTime
      this._tone(ctx, t, { type: 'triangle', freq: 880, freqEnd: 1320, vol: 0.085, attack: 0.004, dur: 0.055 })
      this._tone(ctx, t + 0.008, { type: 'sine', freq: 2093, vol: 0.036, attack: 0.004, dur: 0.11 })
      this._noiseBurst(ctx, t, 0.03, { type: 'bandpass', freq: 2400, q: 2.2, vol: 0.035, decay: 0.28 })
    } catch {
      // Ignore Web Audio failures gracefully
    }
  }
}

export const snowAudio = new SnowAudio()
