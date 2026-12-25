class SnowAudio {
  constructor() {
    this.ctx = null
    this.muted = false
    this.lastStepAt = 0
  }

  ensure() {
    if (this.muted || typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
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
}

export const snowAudio = new SnowAudio()
