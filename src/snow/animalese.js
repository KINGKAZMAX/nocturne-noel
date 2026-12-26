// Pure Web Audio Animalese villager speech synthesizer (inspired by Acedio/animalese.js & moeru-ai/animalese-js).
// Zero external dependencies or audio assets required.

// D major pentatonic strictly within 360Hz-780Hz for a cheerful, musical baseline
const PENTATONIC_HZ = [369.99, 440.0, 493.88, 587.33, 659.25, 739.99]

// Vowel-like bandpass formant sweeps [startHz, endHz] kept within 900Hz-2200Hz
const VOWEL_FORMANTS = [
  [1020, 1480], // open 'a'
  [1180, 1880], // bright 'e'
  [1520, 2180], // squeaky 'i'
  [920, 1240],  // cozy 'o'
  [980, 1560],  // bubbly 'u'
  [1340, 1740], // cute 'ya'
]

const SPEAKABLE_RE = /[\p{L}\p{N}\p{Extended_Pictographic}\p{So}]/u
const QUESTION_END_RE = /[?？][”’"')\]】）\s]*$/u
const EXCLAIM_END_RE = /[!！][”’"')\]】）\s]*$/u

function hashCodePoint(cp) {
  let h = (cp | 0) ^ 0x45d9f3b
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = h ^ (h >>> 16)
  return h >>> 0
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v
}

function tokenizeText(text, maxSyllables) {
  const tokens = []
  let pendingPause = false
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0)
    if (cp == null) continue
    // Ignore invisible joiners / variation selectors so multi-codepoint emojis don't double-trigger
    if (cp === 0x200d || cp === 0xfe0f || cp === 0xfe0e) continue
    if (SPEAKABLE_RE.test(ch)) {
      tokens.push({ cp, pauseBefore: pendingPause && tokens.length > 0 })
      pendingPause = false
      if (tokens.length >= maxSyllables) break
    } else if (tokens.length > 0) {
      pendingPause = true
    }
  }
  return tokens
}

/**
 * Synthesizes bubbly Animal Crossing–style Animalese syllables using Web Audio.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {AudioContext|null} [options.ctx]
 * @param {number} [options.pitch=1.0]
 * @param {boolean} [options.muted=false]
 * @param {number} [options.maxSyllables=10]
 * @param {number} [options.volume=0.08]
 */
export function speakAnimalese(
  text,
  { ctx, pitch = 1.0, muted = false, maxSyllables = 10, volume = 0.08 } = {},
) {
  if (muted || !ctx || typeof text !== 'string') return
  try {
    if (
      ctx.state === 'closed' ||
      typeof ctx.createOscillator !== 'function' ||
      typeof ctx.createBiquadFilter !== 'function' ||
      typeof ctx.createGain !== 'function'
    ) {
      return
    }

    const trimmed = text.trim()
    if (!trimmed) return

    const cap = Math.max(0, Math.floor(Number(maxSyllables) || 0))
    const safeVol = clamp(Number(volume) || 0, 0, 0.35)
    if (cap <= 0 || safeVol <= 0.0005) return

    const tokens = tokenizeText(trimmed, cap)
    if (tokens.length === 0) return

    const safePitch = clamp(Number(pitch) || 1.0, 0.5, 2.2)
    const isQuestion = QUESTION_END_RE.test(trimmed)
    const isExclaim = EXCLAIM_END_RE.test(trimmed)
    const lastIdx = tokens.length - 1
    let cursor = (ctx.currentTime || 0) + 0.015

    for (let i = 0; i < tokens.length; i++) {
      const { cp, pauseBefore } = tokens[i]
      if (pauseBefore) cursor += 0.02

      const h = hashCodePoint(cp)
      const isEmoji = cp >= 0x2600 && cp <= 0x1ffff

      // Deterministic spacing (~58-74ms) and duration (~52-68ms), avoiding syllable overlap
      const step = 0.058 + (((h >>> 24) & 0xff) / 255) * 0.016
      const rawDur = 0.052 + (((h >>> 16) & 0xff) / 255) * 0.016
      const dur = clamp(rawDur, 0.052, Math.min(0.068, step - 0.004))

      // Pentatonic-biased cheerful frequency curve in 360Hz-780Hz × pitch
      const pentBase = PENTATONIC_HZ[h % PENTATONIC_HZ.length]
      const jitterHz = (((h >>> 8) & 0xff) / 255 - 0.5) * 28
      const baseHz = clamp(pentBase + jitterHz, 360, 780)

      // Prosody & question/exclamation inflection
      let phraseMul = 1.0
      let intraGlide = 1.04 + (((h >>> 5) & 0x1f) / 31) * 0.06
      let volMul = isEmoji ? 1.08 : 1.0

      if (isQuestion) {
        if (i === lastIdx) {
          phraseMul = 1.24
          intraGlide = 1.2
        } else if (i === lastIdx - 1) {
          phraseMul = 1.11
          intraGlide = 1.12
        }
      } else if (isExclaim) {
        if (i === lastIdx) {
          phraseMul = 1.16
          intraGlide = 1.13
          volMul *= 1.12
        } else if (i === lastIdx - 1) {
          phraseMul = 1.08
          intraGlide = 1.09
          volMul *= 1.06
        }
      } else if (i === lastIdx && tokens.length > 1) {
        phraseMul = 0.96
        intraGlide = 1.01
      }

      const startFreq = Math.max(120, baseHz * safePitch * phraseMul)
      const endFreq = Math.max(120, startFreq * intraGlide)

      // Mix crisp sawtooth (most syllables) with softer rounded triangle syllables
      const useTriangle = ((h >>> 4) & 3) === 0
      const osc = ctx.createOscillator()
      osc.type = useTriangle ? 'triangle' : 'sawtooth'
      osc.frequency.setValueAtTime(startFreq, cursor)
      osc.frequency.exponentialRampToValueAtTime(endFreq, cursor + dur * 0.78)

      // Sweeping vowel-like bandpass formant filter (900Hz-2200Hz, Q=3.2)
      const [fStartRaw, fEndRaw] = VOWEL_FORMANTS[(h >>> 12) % VOWEL_FORMANTS.length]
      const formantShift = isEmoji || isExclaim ? 1.08 : isQuestion && i === lastIdx ? 1.12 : 1.0
      const fStart = clamp(fStartRaw * formantShift, 900, 2200)
      const fEnd = clamp(fEndRaw * formantShift, 900, 2200)

      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.setValueAtTime(3.2, cursor)
      filter.frequency.setValueAtTime(fStart, cursor)
      filter.frequency.exponentialRampToValueAtTime(fEnd, cursor + dur * 0.7)

      // Soft click-free attack/release envelope
      const peakGain = clamp(safeVol * volMul * (useTriangle ? 1.2 : 1.0), 0.001, 0.4)
      const attack = 0.008
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, cursor)
      gain.gain.linearRampToValueAtTime(peakGain, cursor + attack)
      gain.gain.setValueAtTime(peakGain * 0.85, cursor + dur * 0.56)
      gain.gain.exponentialRampToValueAtTime(0.0001, cursor + dur)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc.onended = () => {
        try {
          osc.disconnect()
          filter.disconnect()
          gain.disconnect()
        } catch {
          // Ignore teardown errors
        }
      }

      osc.start(cursor)
      osc.stop(cursor + dur + 0.012)
      cursor += step
    }
  } catch {
    // Never throw if AudioContext is suspended, closed, or unavailable
  }
}
