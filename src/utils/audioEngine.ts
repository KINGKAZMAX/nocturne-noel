import { MelodyId } from '../types';

type NoteEvent = [midi: number | null, beats: number, bass?: number];

const MELODIES: Record<MelodyId, { bpm: number; notes: NoteEvent[] }> = {
  'silent-night': {
    bpm: 102,
    notes: [
      [67, 1.5, 48], [69, 0.5], [67, 1], [64, 3, 52],
      [67, 1.5, 48], [69, 0.5], [67, 1], [64, 3, 52],
      [74, 2, 55], [74, 1], [71, 3, 55],
      [72, 2, 48], [72, 1], [67, 3, 52],
      [69, 2, 53], [69, 1], [72, 1.5, 53], [71, 0.5], [69, 1],
      [67, 1.5, 48], [69, 0.5], [67, 1], [64, 3, 52],
      [74, 2, 55], [74, 1], [77, 1.5, 55], [74, 0.5], [71, 1],
      [72, 3, 48], [76, 3, 52],
      [72, 1.5, 48], [67, 0.5], [64, 1], [67, 1.5, 55], [65, 0.5], [62, 1],
      [60, 4, 48], [null, 1],
    ],
  },
  'jingle-bells': {
    bpm: 148,
    notes: [
      [64, 1, 48], [64, 1], [64, 2, 52],
      [64, 1, 48], [64, 1], [64, 2, 52],
      [64, 1, 48], [67, 1], [60, 1.5, 48], [62, 0.5], [64, 3, 52], [null, 1],
      [65, 1, 53], [65, 1], [65, 1.5], [65, 0.5],
      [65, 1, 48], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
      [64, 1, 55], [62, 1], [62, 1], [64, 1], [62, 2, 55], [67, 2, 55],
      [64, 1, 48], [64, 1], [64, 2, 52],
      [64, 1, 48], [64, 1], [64, 2, 52],
      [64, 1, 48], [67, 1], [60, 1.5], [62, 0.5], [64, 3, 52], [null, 1],
      [65, 1, 53], [65, 1], [65, 1.5], [65, 0.5],
      [65, 1, 48], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
      [67, 1, 55], [67, 1], [65, 1], [62, 1], [60, 3.5, 48], [null, 0.5],
    ],
  },
  'we-wish': {
    bpm: 132,
    notes: [
      [62, 1, 50],
      [67, 1, 55], [67, 0.5], [69, 0.5], [67, 0.5], [66, 0.5],
      [64, 1, 48], [64, 1], [64, 1],
      [69, 1, 57], [69, 0.5], [71, 0.5], [69, 0.5], [67, 0.5],
      [66, 1, 50], [62, 1], [62, 1],
      [71, 1, 52], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5],
      [67, 1, 48], [64, 1], [62, 0.5], [62, 0.5],
      [64, 1, 50], [69, 1], [66, 1],
      [67, 3, 55],
    ],
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class HolidayAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private playing = false;
  private timerId: number | null = null;
  private melody: MelodyId = 'silent-night';
  private noteIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.24;

      // Soft shimmer echo to feel like a music box in a cozy room
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.28;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.26;
      const wetFilter = this.ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2600;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.34;

      this.delayNode.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(this.delayNode);
      wetFilter.connect(wetGain);
      wetGain.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playMusicBoxTone(freq: number, duration: number, volume = 0.22) {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.delayNode) return;
    const now = ctx.currentTime;

    // Fundamental + bell overtone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.55, duration * 1.9));

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(volume * 0.22, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.28, duration * 0.85));

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.masterGain);
    g1.connect(this.delayNode);
    g2.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration * 2.1 + 0.2);
    osc2.stop(now + duration + 0.2);
  }

  private scheduleNextNote = () => {
    if (!this.playing) return;
    const track = MELODIES[this.melody];
    const [midi, beats, bass] = track.notes[this.noteIndex];
    const beatSec = 60 / track.bpm;
    const dur = beats * beatSec;

    if (midi !== null) {
      this.playMusicBoxTone(midiToFreq(midi), dur, 0.26);
    }
    if (bass !== undefined) {
      this.playMusicBoxTone(midiToFreq(bass), dur * 1.4, 0.14);
    }

    this.noteIndex = (this.noteIndex + 1) % track.notes.length;
    this.timerId = window.setTimeout(this.scheduleNextNote, dur * 1000);
  };

  public startMusic(melody?: MelodyId) {
    if (melody) {
      this.melody = melody;
      this.noteIndex = 0;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.playing) return;
    this.playing = true;
    this.scheduleNextNote();
  }

  public stopMusic() {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public toggleMusic(): boolean {
    if (this.playing) {
      this.stopMusic();
      return false;
    }
    this.startMusic();
    return true;
  }

  public switchMelody(melody: MelodyId) {
    this.melody = melody;
    this.noteIndex = 0;
    if (this.playing) {
      if (this.timerId !== null) window.clearTimeout(this.timerId);
      this.scheduleNextNote();
    } else {
      this.startMusic(melody);
    }
  }

  public isPlaying() {
    return this.playing;
  }

  public getMelody(): MelodyId {
    return this.melody;
  }

  public playWaxCrack() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Crisp percussive crack burst
    const bufSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    // Sparkling reveal arpeggio
    [72, 76, 79, 84].forEach((m, i) => {
      window.setTimeout(() => this.playMusicBoxTone(midiToFreq(m), 0.7, 0.16), 90 + i * 75);
    });
  }

  public playDropGift() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playChimneyHit(combo: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const baseMidi = Math.min(84, 72 + combo * 2);
    this.playMusicBoxTone(midiToFreq(baseMidi), 0.45, 0.24);
    window.setTimeout(() => this.playMusicBoxTone(midiToFreq(baseMidi + 4), 0.65, 0.18), 70);
  }

  public playHangOrnament() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [76, 81, 88].forEach((m, i) => {
      window.setTimeout(() => this.playMusicBoxTone(midiToFreq(m), 0.65, 0.18), i * 65);
    });
  }

  public playSnowShake() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const bufSize = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.sin((i / bufSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.value = 0.22;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    [84, 88, 91, 96].forEach((m, i) => {
      window.setTimeout(() => this.playMusicBoxTone(midiToFreq(m), 0.5, 0.11), i * 55);
    });
  }

  public playStarChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [72, 79, 83, 86, 91].forEach((m, i) => {
      window.setTimeout(() => this.playMusicBoxTone(midiToFreq(m), 1.1, 0.16), i * 95);
    });
  }
}

export const audioEngine = new HolidayAudioEngine();
