import QRCode from 'qrcode'

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/')
  const pad = (4 - (norm.length % 4)) % 4
  const bin = atob(norm + '='.repeat(pad))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file) } catch {}
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function compressPhoto(file, max = 1440, quality = 0.82) {
  const source = await loadBitmap(file)
  const width = source.width || source.naturalWidth
  const height = source.height || source.naturalHeight
  const ratio = Math.min(1, max / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  source.close?.()
  let data = canvas.toDataURL('image/webp', quality)
  if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality)
  return data
}

/** Zero-backend shareable URL hash generator — works permanently on GitHub Pages! */
export async function createShareLink({ name, message, removed, settings, mode }) {
  const payload = {}
  if (name) payload.n = String(name).slice(0, 24)
  if (message) payload.m = String(message).slice(0, 140)
  if (Array.isArray(removed) && removed.length) payload.r = removed
  if (settings) {
    payload.s = {
      p: settings.particles,
      b: settings.boxes,
      l: settings.bells,
      c1: settings.primary,
      c2: settings.accent,
      b1: settings.box1,
      b2: settings.box2,
      bc: settings.bellColor,
    }
  }
  if (mode && mode !== 'tree') payload.md = mode
  const base = location.href.split('#')[0].split('?')[0]
  const encoded = Object.keys(payload).length ? `#gift=${toBase64Url(JSON.stringify(payload))}` : ''
  const url = `${base}${encoded}`
  return { url, audioShared: false }
}

export function readHashGift() {
  try {
    const hash = location.hash || ''
    const match = hash.match(/gift=([A-Za-z0-9\-_]+)/)
    if (!match) return null
    const raw = JSON.parse(fromBase64Url(match[1]))
    return {
      name: typeof raw.n === 'string' ? raw.n : '',
      message: typeof raw.m === 'string' ? raw.m : '愿今夜的星光，落在你身旁。',
      removed: Array.isArray(raw.r) ? raw.r : [],
      mode: raw.md === 'float' ? 'float' : 'tree',
      settings: raw.s ? {
        particles: Number(raw.s.p) || 6000,
        boxes: Number(raw.s.b) ?? 220,
        bells: Number(raw.s.l) ?? 220,
        primary: raw.s.c1 || '#ffd98a',
        accent: raw.s.c2 || '#ff5964',
        box1: raw.s.b1 || '#a02a41',
        box2: raw.s.b2 || '#2d7561',
        bellColor: raw.s.bc || '#f2c14e',
      } : null,
      photos: [],
      hasAudio: false,
    }
  } catch {
    return null
  }
}

export async function loadGift() {
  const hashData = readHashGift()
  if (hashData) return hashData
  throw new Error('not-found')
}

export async function loadGiftAudio() {
  throw new Error('not-found')
}

export async function makeQrDataUrl(url) {
  return QRCode.toDataURL(url, {
    width: 192,
    margin: 1,
    color: { dark: '#0b1824', light: '#fdf8ef' },
  })
}

export function exportPosterPng({ name, message }) {
  try {
    const glCanvas = document.querySelector('canvas')
    const W = 1080
    const H = 1440
    const out = document.createElement('canvas')
    out.width = W
    out.height = H
    const ctx = out.getContext('2d')
    if (!ctx) return false

    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#05101b')
    bg.addColorStop(0.6, '#0a202d')
    bg.addColorStop(1, '#04090f')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
      const boxX = 56
      const boxY = 56
      const boxW = W - 112
      const boxH = 1020
      const ia = glCanvas.width / glCanvas.height
      const ba = boxW / boxH
      let dw = boxW
      let dh = boxH
      let dx = boxX
      let dy = boxY
      if (ia > ba) {
        dh = boxH
        dw = boxH * ia
        dx = boxX - (dw - boxW) / 2
      } else {
        dw = boxW
        dh = boxW / ia
        dy = boxY - (dh - boxH) * 0.45
      }
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(boxX, boxY, boxW, boxH, 24)
      ctx.clip()
      ctx.drawImage(glCanvas, dx, dy, dw, dh)
      const fade = ctx.createLinearGradient(0, boxY + boxH - 220, 0, boxY + boxH)
      fade.addColorStop(0, 'rgba(5,12,20,0)')
      fade.addColorStop(1, 'rgba(5,12,20,0.78)')
      ctx.fillStyle = fade
      ctx.fillRect(boxX, boxY + boxH - 220, boxW, 220)
      ctx.restore()
      ctx.strokeStyle = 'rgba(244, 214, 152, 0.36)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(boxX, boxY, boxW, boxH, 24)
      ctx.stroke()
    }

    ctx.textAlign = 'center'
    ctx.fillStyle = '#f5d796'
    ctx.font = 'italic 600 72px "Cormorant Garamond", Georgia, serif'
    ctx.fillText('Merry Christmas', W / 2, 1178)

    const wishLine = name ? `${name}，${message}` : (message || '愿今夜的星光，落在你身旁。')
    ctx.fillStyle = 'rgba(248, 240, 224, 0.9)'
    ctx.font = '400 28px "Noto Serif SC", "PingFang SC", serif'
    ctx.fillText(wishLine.slice(0, 34), W / 2, 1248)

    ctx.strokeStyle = 'rgba(244, 214, 152, 0.38)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(W / 2 - 80, 1292)
    ctx.lineTo(W / 2 + 80, 1292)
    ctx.stroke()

    ctx.fillStyle = 'rgba(235, 224, 200, 0.56)'
    ctx.font = '400 20px "Cormorant Garamond", Georgia, serif'
    ctx.fillText('AURORA NOËL  ·  2026 · 12 · 25', W / 2, 1344)

    const a = document.createElement('a')
    a.href = out.toDataURL('image/png')
    a.download = `aurora-noel-${Date.now()}.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    return true
  } catch {
    return false
  }
}
