import * as T from 'three'
import { CABIN_SPOTS, ICE_POND, SNOW_TRAIL_SIZE, TRAIN_RADIUS, WORLD_RADIUS } from './constants'

/** Creates a crisp high-contrast floating label sprite for player name /真人 badge / emote bubble */
export function makeLabelTexture(text, { isSelf = false, isReal = false, emote = '' } = {}) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 192
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, 512, 192)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (emote) {
    ctx.font = '700 40px "PingFang SC", "Noto Serif SC", sans-serif'
    const ew = Math.min(440, Math.max(180, ctx.measureText(emote).width + 68))
    const ex = 256 - ew / 2
    const ey = 10
    const eh = 74

    ctx.save()
    ctx.shadowColor = 'rgba(10, 18, 34, 0.38)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4
    ctx.fillStyle = 'rgba(255, 252, 245, 0.97)'
    ctx.beginPath()
    ctx.roundRect(ex, ey, ew, eh, 37)
    ctx.fill()
    ctx.restore()

    // Tiny speech-bubble pointer
    ctx.fillStyle = 'rgba(255, 252, 245, 0.97)'
    ctx.beginPath()
    ctx.moveTo(242, ey + eh - 2)
    ctx.lineTo(270, ey + eh - 2)
    ctx.lineTo(256, ey + eh + 14)
    ctx.closePath()
    ctx.fill()

    ctx.strokeStyle = 'rgba(224, 162, 62, 0.92)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(ex, ey, ew, eh, 37)
    ctx.stroke()

    ctx.fillStyle = '#1b2638'
    ctx.fillText(emote, 256, ey + eh / 2 + 2)
  }

  // High-contrast name pill legible from afar against bright snow and twilight sky
  ctx.font = '700 44px "PingFang SC", Inter, sans-serif'
  const label = isSelf ? `★ ${text}` : isReal ? `● ${text}` : text
  const tw = Math.min(476, Math.max(140, ctx.measureText(label).width + 72))
  const px = 256 - tw / 2
  const py = 108
  const ph = 70

  ctx.save()
  ctx.shadowColor = 'rgba(6, 12, 26, 0.55)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 5
  ctx.fillStyle = isSelf
    ? 'rgba(202, 46, 58, 0.96)'
    : isReal
    ? 'rgba(18, 122, 95, 0.95)'
    : 'rgba(10, 19, 36, 0.86)'
  ctx.beginPath()
  ctx.roundRect(px, py, tw, ph, 35)
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = isSelf
    ? 'rgba(255, 232, 168, 0.96)'
    : isReal
    ? 'rgba(188, 255, 224, 0.92)'
    : 'rgba(218, 236, 255, 0.42)'
  ctx.lineWidth = isSelf || isReal ? 4.5 : 3
  ctx.beginPath()
  ctx.roundRect(px, py, tw, ph, 35)
  ctx.stroke()

  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.strokeStyle = 'rgba(6, 12, 24, 0.72)'
  ctx.lineWidth = 7
  ctx.strokeText(label, 256, py + ph / 2 + 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(label, 256, py + ph / 2 + 2)
  return c
}

/** Procedural soft ice-blue recessed footprint brush with delicate sunlit snow rim */
export function makeTrailBrushCanvas() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')

  // Subtle sunlit snow lip slightly offset down-right
  const rim = ctx.createRadialGradient(35, 35, 8, 35, 35, 29)
  rim.addColorStop(0, 'rgba(255, 255, 255, 0.24)')
  rim.addColorStop(0.7, 'rgba(255, 255, 255, 0.08)')
  rim.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = rim
  ctx.fillRect(0, 0, 64, 64)

  // Cool cerulean ice-shadow dimple
  const g = ctx.createRadialGradient(30, 30, 2, 32, 32, 27)
  g.addColorStop(0, 'rgba(104, 146, 198, 0.42)')
  g.addColorStop(0.45, 'rgba(132, 174, 218, 0.24)')
  g.addColorStop(0.78, 'rgba(170, 202, 236, 0.09)')
  g.addColorStop(1, 'rgba(170, 202, 236, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return c
}

function buildSnowBaseCanvas() {
  const c = document.createElement('canvas')
  c.width = SNOW_TRAIL_SIZE
  c.height = SNOW_TRAIL_SIZE
  const ctx = c.getContext('2d')
  const span = WORLD_RADIUS * 2.15
  const toU = (wx) => (wx / span + 0.5) * SNOW_TRAIL_SIZE
  const toV = (wz) => (wz / span + 0.5) * SNOW_TRAIL_SIZE
  const toPx = (m) => (m / span) * SNOW_TRAIL_SIZE

  // Bright powdery snow base
  ctx.fillStyle = '#eff5fc'
  ctx.fillRect(0, 0, SNOW_TRAIL_SIZE, SNOW_TRAIL_SIZE)

  // Soft twilight drift tinting around far perimeter
  const edgeGrad = ctx.createRadialGradient(
    SNOW_TRAIL_SIZE * 0.5,
    SNOW_TRAIL_SIZE * 0.5,
    toPx(12),
    SNOW_TRAIL_SIZE * 0.5,
    SNOW_TRAIL_SIZE * 0.5,
    toPx(WORLD_RADIUS * 1.1)
  )
  edgeGrad.addColorStop(0, 'rgba(255, 250, 240, 0.22)')
  edgeGrad.addColorStop(0.45, 'rgba(232, 242, 252, 0.0)')
  edgeGrad.addColorStop(1, 'rgba(182, 206, 234, 0.34)')
  ctx.fillStyle = edgeGrad
  ctx.fillRect(0, 0, SNOW_TRAIL_SIZE, SNOW_TRAIL_SIZE)

  // Subtle worn village footpaths connecting plaza, train ring, spawn, cabins & pond
  const drawSoftPath = (points, widthM, alpha = 0.3) => {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    // Outer soft powder bank
    ctx.strokeStyle = `rgba(210, 226, 245, ${alpha * 0.65})`
    ctx.lineWidth = toPx(widthM * 1.45)
    ctx.beginPath()
    points.forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(toU(x), toV(z))
      else ctx.lineTo(toU(x), toV(z))
    })
    ctx.stroke()
    // Inner trodden ice-blue trail
    ctx.strokeStyle = `rgba(176, 204, 232, ${alpha})`
    ctx.lineWidth = toPx(widthM * 0.85)
    ctx.stroke()
    ctx.restore()
  }

  // Promenade loop just outside train ring
  ctx.save()
  ctx.strokeStyle = 'rgba(184, 209, 236, 0.24)'
  ctx.lineWidth = toPx(2.3)
  ctx.beginPath()
  ctx.arc(toU(0), toV(0), toPx(TRAIN_RADIUS + 2.65), 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(212, 228, 246, 0.22)'
  ctx.lineWidth = toPx(3.6)
  ctx.stroke()
  ctx.restore()

  // Main welcome path from spawn (0, 12.8) toward plaza center
  drawSoftPath([[0, 22], [0, 12.8], [0, TRAIN_RADIUS + 1.8]], 2.1, 0.32)

  // Gentle curved trails toward each cabin doorstep
  for (const cabin of CABIN_SPOTS) {
    const dirX = Math.sin(cabin.rot)
    const dirZ = Math.cos(cabin.rot)
    const doorX = cabin.x + dirX * 3.4
    const doorZ = cabin.z + dirZ * 3.4
    const len = Math.hypot(doorX, doorZ)
    const entryR = TRAIN_RADIUS + 2.65
    const ex = (doorX / len) * entryR
    const ez = (doorZ / len) * entryR
    const mx = (ex + doorX) * 0.5 + (doorZ / len) * 1.4
    const mz = (ez + doorZ) * 0.5 - (doorX / len) * 1.4
    drawSoftPath([[ex, ez], [mx, mz], [doorX, doorZ]], 1.45, 0.26)
  }

  // Path toward the sparkling ice pond
  drawSoftPath([[TRAIN_RADIUS + 2.2, -1.6], [ICE_POND.x - ICE_POND.rx + 0.6, ICE_POND.z + 0.5]], 1.6, 0.28)

  // Subtle sparkling snow grain & tiny icy glints (deterministic PRNG for consistent look)
  let seed = 4219
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < 4600; i++) {
    const x = rand() * SNOW_TRAIL_SIZE
    const y = rand() * SNOW_TRAIL_SIZE
    if (i % 5 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
      ctx.fillRect(x, y, 1.8, 1.8)
    } else if (i % 5 === 1) {
      ctx.fillStyle = 'rgba(186, 214, 242, 0.24)'
      ctx.fillRect(x, y, 2.2, 2.2)
    } else {
      ctx.fillStyle = 'rgba(218, 234, 252, 0.26)'
      ctx.fillRect(x, y, 1.6, 1.6)
    }
  }

  // Scattered subtle footprints along footpaths so the ground immediately feels alive
  const footBrush = makeTrailBrushCanvas()
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? -0.34 : 0.34
    const z = 11.2 + i * 0.65
    ctx.save()
    ctx.globalAlpha = 0.2
    ctx.drawImage(footBrush, toU(side) - 5, toV(z) - 5, 10, 10)
    ctx.restore()
  }

  return c
}

export function createSnowTrailController() {
  const baseCanvas = buildSnowBaseCanvas()
  const canvas = document.createElement('canvas')
  canvas.width = SNOW_TRAIL_SIZE
  canvas.height = SNOW_TRAIL_SIZE
  const ctx = canvas.getContext('2d')
  ctx.drawImage(baseCanvas, 0, 0)

  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const brush = makeTrailBrushCanvas()
  let lastFade = 0

  return {
    texture,
    stamp(worldX, worldZ, radius = 0.52, strength = 0.55) {
      const span = WORLD_RADIUS * 2.15
      const u = (worldX / span + 0.5) * SNOW_TRAIL_SIZE
      const v = (worldZ / span + 0.5) * SNOW_TRAIL_SIZE
      const px = (radius / span) * SNOW_TRAIL_SIZE * 2.25
      ctx.save()
      ctx.globalAlpha = strength
      ctx.drawImage(brush, u - px / 2, v - px / 2, px, px)
      ctx.restore()
      texture.needsUpdate = true
    },
    tickFade(now) {
      // Fresh snowfall gently covers old footprints while preserving subtle village paths
      if (now - lastFade < 1200) return
      lastFade = now
      ctx.save()
      ctx.globalAlpha = 0.036
      ctx.drawImage(baseCanvas, 0, 0)
      ctx.restore()
      texture.needsUpdate = true
    },
  }
}

/** Builds a detailed circular Christmas railway track: frosted gravel ballast + timber sleepers + metallic silver steel rails */
export function buildRailroadRing(radius = TRAIN_RADIUS) {
  const group = new T.Group()
  group.name = 'holiday-railroad-ring'

  // Procedural frosted gravel ballast texture (u = circumference, v = inner->outer radius)
  const bc = document.createElement('canvas')
  bc.width = 256
  bc.height = 128
  const bctx = bc.getContext('2d')
  bctx.clearRect(0, 0, 256, 128)

  const grad = bctx.createLinearGradient(0, 0, 0, 128)
  grad.addColorStop(0.0, 'rgba(232, 242, 252, 0.0)')
  grad.addColorStop(0.14, 'rgba(220, 234, 248, 0.72)')
  grad.addColorStop(0.26, 'rgba(138, 146, 158, 0.88)')
  grad.addColorStop(0.5, 'rgba(112, 118, 128, 0.94)')
  grad.addColorStop(0.74, 'rgba(138, 146, 158, 0.88)')
  grad.addColorStop(0.86, 'rgba(220, 234, 248, 0.72)')
  grad.addColorStop(1.0, 'rgba(232, 242, 252, 0.0)')
  bctx.fillStyle = grad
  bctx.fillRect(0, 0, 256, 128)

  // Gravel stones & frost flecks
  let seed = 8813
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256
    const y = 14 + rand() * 100
    const edgeFade = 1 - Math.abs(y - 64) / 56
    if (rand() > edgeFade + 0.15) continue
    const r = 1 + rand() * 2.4
    const pick = i % 4
    bctx.fillStyle =
      pick === 0
        ? 'rgba(244, 250, 255, 0.65)'
        : pick === 1
        ? 'rgba(92, 98, 110, 0.55)'
        : pick === 2
        ? 'rgba(154, 150, 142, 0.5)'
        : 'rgba(182, 194, 210, 0.45)'
    bctx.beginPath()
    bctx.arc(x, y, r, 0, Math.PI * 2)
    bctx.fill()
  }

  const ballastTex = new T.CanvasTexture(bc)
  ballastTex.colorSpace = T.SRGBColorSpace
  ballastTex.wrapS = T.RepeatWrapping
  ballastTex.wrapT = T.ClampToEdgeWrapping
  ballastTex.repeat.set(Math.max(12, Math.round(radius * 2.4)), 1)

  const innerR = radius - 0.88
  const outerR = radius + 0.88
  const segs = 128
  const ballastGeo = new T.RingGeometry(innerR, outerR, segs, 1)
  // Remap planar RingGeometry UVs to polar coordinates (u along ring, v inner -> outer)
  const posAttr = ballastGeo.attributes.position
  const uvAttr = ballastGeo.attributes.uv
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i)
    const vy = posAttr.getY(i)
    const vr = Math.hypot(vx, vy)
    const ang = (Math.atan2(vy, vx) + Math.PI * 2) % (Math.PI * 2)
    uvAttr.setXY(i, ang / (Math.PI * 2), (vr - innerR) / (outerR - innerR))
  }
  uvAttr.needsUpdate = true

  const ballast = new T.Mesh(
    ballastGeo,
    new T.MeshStandardMaterial({
      map: ballastTex,
      transparent: true,
      roughness: 0.94,
      metalness: 0.02,
      depthWrite: false,
    })
  )
  ballast.rotation.x = -Math.PI / 2
  ballast.position.y = 0.022
  ballast.receiveShadow = true
  group.add(ballast)

  // Radial wooden railway sleepers (single InstancedMesh draw call)
  const sleeperCount = Math.max(48, Math.round((2 * Math.PI * radius) / 0.44))
  const sleeperGeo = new T.BoxGeometry(1.12, 0.055, 0.145)
  const sleeperMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.04 })
  const sleepers = new T.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount)
  sleepers.receiveShadow = true
  sleepers.castShadow = false

  const plateGeo = new T.BoxGeometry(0.11, 0.018, 0.13)
  const plateMat = new T.MeshStandardMaterial({ color: '#39424f', metalness: 0.72, roughness: 0.45 })
  const plates = new T.InstancedMesh(plateGeo, plateMat, sleeperCount * 2)

  const dummy = new T.Object3D()
  const tieColor = new T.Color()
  const woodShades = ['#6f4b32', '#64422b', '#795439', '#5c3d28']
  const railHalfGauge = 0.3

  for (let i = 0; i < sleeperCount; i++) {
    const a = (i / sleeperCount) * Math.PI * 2
    const cx = Math.cos(a) * radius
    const cz = Math.sin(a) * radius
    dummy.position.set(cx, 0.046, cz)
    dummy.rotation.set(0, -a, 0)
    dummy.updateMatrix()
    sleepers.setMatrixAt(i, dummy.matrix)
    tieColor.set(woodShades[i % woodShades.length])
    sleepers.setColorAt(i, tieColor)

    for (let s = 0; s < 2; s++) {
      const rr = radius + (s === 0 ? -railHalfGauge : railHalfGauge)
      dummy.position.set(Math.cos(a) * rr, 0.078, Math.sin(a) * rr)
      dummy.rotation.set(0, -a, 0)
      dummy.updateMatrix()
      plates.setMatrixAt(i * 2 + s, dummy.matrix)
    }
  }
  sleepers.instanceMatrix.needsUpdate = true
  if (sleepers.instanceColor) sleepers.instanceColor.needsUpdate = true
  plates.instanceMatrix.needsUpdate = true
  group.add(sleepers, plates)

  // Two continuous metallic silver-grey steel rails
  const railMat = new T.MeshStandardMaterial({
    color: '#c4d0de',
    metalness: 0.88,
    roughness: 0.24,
    emissive: '#3b4a5e',
    emissiveIntensity: 0.14,
  })
  for (const offset of [-railHalfGauge, railHalfGauge]) {
    const rail = new T.Mesh(new T.TorusGeometry(radius + offset, 0.032, 8, segs), railMat)
    rail.rotation.x = Math.PI / 2
    rail.scale.set(1, 1, 1.55)
    rail.position.y = 0.098
    rail.castShadow = true
    group.add(rail)
  }

  return group
}

/** Builds a sparkling frozen ice pond with feathered frost rim, delicate ice cracks & low snowbank edging */
export function buildSparklingIcePond(rx = ICE_POND.rx, rz = ICE_POND.rz) {
  const group = new T.Group()
  group.name = 'sparkling-ice-pond'

  const size = 512
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, size, size)

  const cx = size / 2
  const cy = size / 2
  const R = size * 0.485

  // Glacial blue gradient fading softly into feathered white frost edge
  const iceGrad = ctx.createRadialGradient(cx - 28, cy - 22, 16, cx, cy, R)
  iceGrad.addColorStop(0.0, 'rgba(92, 168, 212, 0.96)')
  iceGrad.addColorStop(0.42, 'rgba(134, 200, 234, 0.94)')
  iceGrad.addColorStop(0.72, 'rgba(182, 224, 246, 0.92)')
  iceGrad.addColorStop(0.84, 'rgba(230, 244, 255, 0.88)')
  iceGrad.addColorStop(0.93, 'rgba(244, 250, 255, 0.52)')
  iceGrad.addColorStop(1.0, 'rgba(244, 250, 255, 0.0)')
  ctx.fillStyle = iceGrad
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.fill()

  // Soft diagonal specular sheen bands across the frozen lake
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, R * 0.84, 0, Math.PI * 2)
  ctx.clip()
  ctx.rotate(-0.48)
  const sheen = ctx.createLinearGradient(0, 60, 0, 520)
  sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0)')
  sheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.22)')
  sheen.addColorStop(0.36, 'rgba(255, 255, 255, 0.06)')
  sheen.addColorStop(0.62, 'rgba(255, 255, 255, 0.16)')
  sheen.addColorStop(0.74, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = sheen
  ctx.fillRect(-200, 0, 900, 600)
  ctx.restore()

  // Delicate branching crystalline ice cracks
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const drawCrack = (x0, y0, ang, len, width, alpha, depth) => {
    if (depth <= 0 || len < 14) return
    const steps = 4
    let x = x0
    let y = y0
    let a = ang
    ctx.strokeStyle = `rgba(236, 249, 255, ${alpha})`
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.42
      const seg = len / steps
      x += Math.cos(a) * seg
      y += Math.sin(a) * seg
      if (Math.hypot(x - cx, y - cy) > R * 0.85) break
      ctx.lineTo(x, y)
      if (rand() < 0.45) {
        drawCrack(x, y, a + (rand() > 0.5 ? 0.55 : -0.55), len * 0.58, width * 0.65, alpha * 0.72, depth - 1)
      }
    }
    ctx.stroke()
  }

  ctx.lineCap = 'round'
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4
    const dist = 24 + rand() * 75
    drawCrack(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, a + (rand() - 0.5) * 0.8, 95 + rand() * 55, 1.9, 0.55, 2)
  }

  // Sparkling frost crystals across surface
  for (let i = 0; i < 190; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * R * 0.88
    const sx = cx + Math.cos(a) * d
    const sy = cy + Math.sin(a) * d
    const sz = 1.2 + rand() * 2.2
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(218, 244, 255, 0.55)'
    ctx.beginPath()
    ctx.arc(sx, sy, sz, 0, Math.PI * 2)
    ctx.fill()
  }

  // Roughness map: slick mirror center, powdery matte frosted rim
  const rc = document.createElement('canvas')
  rc.width = 256
  rc.height = 256
  const rctx = rc.getContext('2d')
  rctx.fillStyle = '#e0e0e0'
  rctx.fillRect(0, 0, 256, 256)
  const rg = rctx.createRadialGradient(128, 128, 18, 128, 128, 120)
  rg.addColorStop(0.0, '#1e1e1e')
  rg.addColorStop(0.68, '#383838')
  rg.addColorStop(0.86, '#c8c8c8')
  rg.addColorStop(1.0, '#f2f2f2')
  rctx.fillStyle = rg
  rctx.beginPath()
  rctx.arc(128, 128, 124, 0, Math.PI * 2)
  rctx.fill()

  const iceTex = new T.CanvasTexture(c)
  iceTex.colorSpace = T.SRGBColorSpace
  const roughTex = new T.CanvasTexture(rc)

  const pondSurface = new T.Mesh(
    new T.CircleGeometry(1, 64),
    new T.MeshStandardMaterial({
      map: iceTex,
      roughnessMap: roughTex,
      roughness: 1.0,
      metalness: 0.34,
      emissive: '#3e92bf',
      emissiveIntensity: 0.16,
      transparent: true,
      depthWrite: false,
    })
  )
  pondSurface.rotation.x = -Math.PI / 2
  pondSurface.scale.set(rx, rz, 1)
  pondSurface.position.y = 0.014
  pondSurface.receiveShadow = true
  group.add(pondSurface)

  // Low organic snowbank puffs hugging the pond perimeter so it feels nestled into the terrain
  const bankMat = new T.MeshStandardMaterial({ color: '#eef6ff', roughness: 0.92 })
  const bankGeo = new T.SphereGeometry(1, 10, 8)
  const bankCount = 18
  for (let i = 0; i < bankCount; i++) {
    const a = (i / bankCount) * Math.PI * 2 + (rand() - 0.5) * 0.18
    const rr = 0.96 + rand() * 0.08
    const puff = new T.Mesh(bankGeo, bankMat)
    const sx = 0.65 + rand() * 0.55
    const sz = 0.5 + rand() * 0.42
    const sy = 0.09 + rand() * 0.07
    puff.scale.set(sx, sy, sz)
    puff.position.set(Math.cos(a) * rx * rr, sy * 0.25, Math.sin(a) * rz * rr)
    puff.rotation.y = a
    puff.receiveShadow = true
    group.add(puff)
  }

  return group
}

/** Builds a charming low-poly translucent ghost preview matching Kenney snowman-hat style for build step 3/3 */
export function buildSnowmanPreview() {
  const group = new T.Group()
  group.name = 'snowman-preview'

  const ghostOpts = { transparent: true, depthWrite: false, flatShading: true }
  const snowGhost = new T.MeshStandardMaterial({
    color: '#e8f5ff',
    emissive: '#8fd0ff',
    emissiveIntensity: 0.35,
    opacity: 0.42,
    roughness: 0.85,
    ...ghostOpts,
  })
  const hatGhost = new T.MeshStandardMaterial({
    color: '#253142',
    emissive: '#5ea8e8',
    emissiveIntensity: 0.22,
    opacity: 0.52,
    roughness: 0.65,
    ...ghostOpts,
  })
  const scarfGhost = new T.MeshStandardMaterial({
    color: '#e04f5c',
    emissive: '#ff8a96',
    emissiveIntensity: 0.25,
    opacity: 0.56,
    roughness: 0.72,
    ...ghostOpts,
  })
  const carrotGhost = new T.MeshStandardMaterial({
    color: '#f27f2e',
    emissive: '#ffa357',
    emissiveIntensity: 0.3,
    opacity: 0.66,
    roughness: 0.65,
    ...ghostOpts,
  })
  const twigGhost = new T.MeshStandardMaterial({
    color: '#6b472d',
    emissive: '#9a7858',
    emissiveIntensity: 0.15,
    opacity: 0.5,
    roughness: 0.85,
    ...ghostOpts,
  })
  const coalGhost = new T.MeshStandardMaterial({
    color: '#1b2230',
    opacity: 0.58,
    roughness: 0.6,
    ...ghostOpts,
  })

  // Subtle glowing ground guide ring
  const guide = new T.Mesh(
    new T.RingGeometry(0.86, 1.02, 28),
    new T.MeshBasicMaterial({
      color: '#a8e2ff',
      transparent: true,
      opacity: 0.58,
      side: T.DoubleSide,
      depthWrite: false,
    })
  )
  guide.rotation.x = -Math.PI / 2
  guide.position.y = 0.035
  group.add(guide)

  // Stacked Kenney-proportioned low-poly snow spheres (~2.45m total height with top hat)
  const rBase = 0.76
  const rMid = 0.54
  const rHead = 0.4
  const baseY = rBase * 0.8
  const baseBall = new T.Mesh(new T.IcosahedronGeometry(rBase, 1), snowGhost)
  baseBall.position.y = baseY
  group.add(baseBall)

  const midY = baseY + rBase * 0.76 + rMid * 0.62
  const midBall = new T.Mesh(new T.IcosahedronGeometry(rMid, 1), snowGhost)
  midBall.position.y = midY
  group.add(midBall)

  // Coal buttons
  for (let i = -1; i <= 1; i++) {
    const btn = new T.Mesh(new T.SphereGeometry(0.055, 6, 6), coalGhost)
    btn.position.set(0, midY + i * 0.16, rMid * 0.9)
    group.add(btn)
  }

  // Twig arms
  const armGeo = new T.CylinderGeometry(0.028, 0.04, 0.85, 5)
  const armL = new T.Mesh(armGeo, twigGhost)
  armL.position.set(-rMid - 0.28, midY + 0.1, 0)
  armL.rotation.z = 1.05
  const armR = new T.Mesh(armGeo, twigGhost)
  armR.position.set(rMid + 0.28, midY + 0.1, 0)
  armR.rotation.z = -1.05
  group.add(armL, armR)

  // Cozy crimson scarf + hanging tail
  const scarf = new T.Mesh(new T.TorusGeometry(rMid * 0.72, 0.085, 6, 12), scarfGhost)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = midY + rMid * 0.82
  const scarfTail = new T.Mesh(new T.BoxGeometry(0.14, 0.42, 0.06), scarfGhost)
  scarfTail.position.set(rMid * 0.44, midY + rMid * 0.42, rMid * 0.46)
  scarfTail.rotation.z = -0.2
  group.add(scarf, scarfTail)

  // Head + carrot nose + coal eyes
  const headY = midY + rMid * 0.82 + rHead * 0.72
  const head = new T.Mesh(new T.IcosahedronGeometry(rHead, 1), snowGhost)
  head.position.y = headY
  group.add(head)

  const nose = new T.Mesh(new T.ConeGeometry(0.072, 0.4, 7), carrotGhost)
  nose.rotation.x = Math.PI / 2
  nose.position.set(0, headY - 0.01, rHead + 0.14)
  const eyeL = new T.Mesh(new T.SphereGeometry(0.048, 6, 6), coalGhost)
  eyeL.position.set(-0.13, headY + 0.09, rHead * 0.88)
  const eyeR = new T.Mesh(new T.SphereGeometry(0.048, 6, 6), coalGhost)
  eyeR.position.set(0.13, headY + 0.09, rHead * 0.88)
  group.add(nose, eyeL, eyeR)

  // Classic top hat with crimson ribbon band
  const hatBaseY = headY + rHead * 0.78
  const brim = new T.Mesh(new T.CylinderGeometry(rHead * 0.96, rHead * 0.96, 0.055, 10), hatGhost)
  brim.position.y = hatBaseY
  const crown = new T.Mesh(new T.CylinderGeometry(rHead * 0.56, rHead * 0.62, 0.44, 10), hatGhost)
  crown.position.y = hatBaseY + 0.22
  const band = new T.Mesh(new T.CylinderGeometry(rHead * 0.61, rHead * 0.62, 0.085, 10), scarfGhost)
  band.position.y = hatBaseY + 0.075
  group.add(brim, crown, band)

  return group
}

/** Builds an adorable bundled-up chibi winter character */
export function buildCharacterMesh(palette, name, { isSelf = false, isReal = false } = {}) {
  const root = new T.Group()
  const bodyPivot = new T.Group()
  root.add(bodyPivot)

  const coatMat = new T.MeshStandardMaterial({ color: palette.coat, roughness: 0.72, metalness: 0.04 })
  const trimMat = new T.MeshStandardMaterial({ color: palette.trim, roughness: 0.9 })
  const scarfMat = new T.MeshStandardMaterial({ color: palette.scarf, roughness: 0.78 })
  const hatMat = new T.MeshStandardMaterial({ color: palette.hat, roughness: 0.8 })
  const skinMat = new T.MeshStandardMaterial({ color: palette.skin, roughness: 0.65 })
  const darkMat = new T.MeshStandardMaterial({ color: '#1b2230', roughness: 0.45 })
  const blushMat = new T.MeshBasicMaterial({ color: '#ff8da1', transparent: true, opacity: 0.68 })

  // Ground contact shadow
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.62, 20),
    new T.MeshBasicMaterial({ color: '#5c7ca0', transparent: true, opacity: 0.28, depthWrite: false })
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.025
  root.add(shadow)

  // Puffer coat torso (tapered cozy capsule)
  const torso = new T.Mesh(new T.CylinderGeometry(0.32, 0.46, 0.78, 16), coatMat)
  torso.position.y = 0.64
  torso.castShadow = true
  bodyPivot.add(torso)

  // Fluffy hem trim
  const hem = new T.Mesh(new T.TorusGeometry(0.44, 0.075, 10, 22), trimMat)
  hem.rotation.x = Math.PI / 2
  hem.position.y = 0.29
  bodyPivot.add(hem)

  // Head
  const head = new T.Mesh(new T.SphereGeometry(0.34, 18, 16), skinMat)
  head.position.y = 1.24
  head.castShadow = true
  bodyPivot.add(head)

  // Cute glossy eyes & rosy cheeks
  const eyeGeo = new T.SphereGeometry(0.044, 10, 10)
  const eyeL = new T.Mesh(eyeGeo, darkMat)
  eyeL.position.set(-0.11, 1.26, 0.3)
  const eyeR = new T.Mesh(eyeGeo, darkMat)
  eyeR.position.set(0.11, 1.26, 0.3)
  const cheekGeo = new T.CircleGeometry(0.055, 10)
  const cheekL = new T.Mesh(cheekGeo, blushMat)
  cheekL.position.set(-0.18, 1.18, 0.285)
  cheekL.rotation.y = -0.35
  const cheekR = new T.Mesh(cheekGeo, blushMat)
  cheekR.position.set(0.18, 1.18, 0.285)
  cheekR.rotation.y = 0.35
  bodyPivot.add(eyeL, eyeR, cheekL, cheekR)

  // Knit Beanie + Pom-pom!
  const beanie = new T.Mesh(new T.SphereGeometry(0.355, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat)
  beanie.position.y = 1.29
  const brim = new T.Mesh(new T.TorusGeometry(0.33, 0.08, 10, 22), trimMat)
  brim.rotation.x = Math.PI / 2
  brim.position.y = 1.36
  const pom = new T.Mesh(new T.SphereGeometry(0.11, 12, 10), trimMat)
  pom.position.set(0, 1.66, -0.05)
  bodyPivot.add(beanie, brim, pom)

  // Cozy Scarf + fluttering tail
  const scarfRing = new T.Mesh(new T.TorusGeometry(0.31, 0.08, 10, 22), scarfMat)
  scarfRing.rotation.x = Math.PI / 2
  scarfRing.position.y = 0.99
  const scarfTail = new T.Mesh(new T.BoxGeometry(0.14, 0.4, 0.06), scarfMat)
  scarfTail.position.set(0.18, 0.84, -0.34)
  scarfTail.rotation.x = 0.35
  bodyPivot.add(scarfRing, scarfTail)

  // Arms & Mittens
  const armL = new T.Group()
  armL.position.set(-0.42, 0.86, 0)
  const armLMesh = new T.Mesh(new T.CapsuleGeometry(0.09, 0.28, 6, 10), coatMat)
  armLMesh.position.y = -0.16
  const mittenL = new T.Mesh(new T.SphereGeometry(0.105, 10, 10), scarfMat)
  mittenL.position.y = -0.34
  armL.add(armLMesh, mittenL)
  armL.rotation.z = 0.28

  const armR = new T.Group()
  armR.position.set(0.42, 0.86, 0)
  const armRMesh = new T.Mesh(new T.CapsuleGeometry(0.09, 0.28, 6, 10), coatMat)
  armRMesh.position.y = -0.16
  const mittenR = new T.Mesh(new T.SphereGeometry(0.105, 10, 10), scarfMat)
  mittenR.position.y = -0.34
  armR.add(armRMesh, mittenR)
  armR.rotation.z = -0.28
  bodyPivot.add(armL, armR)

  // Little Boots
  const legL = new T.Mesh(new T.CapsuleGeometry(0.105, 0.18, 6, 10), darkMat)
  legL.position.set(-0.17, 0.16, 0)
  const legR = new T.Mesh(new T.CapsuleGeometry(0.105, 0.18, 6, 10), darkMat)
  legR.position.set(0.17, 0.16, 0)
  bodyPivot.add(legL, legR)

  // Held charging snowball preview inside right hand!
  const chargeBall = new T.Mesh(
    new T.SphereGeometry(0.18, 12, 12),
    new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, emissive: '#cde6ff', emissiveIntensity: 0.22 })
  )
  chargeBall.position.set(0.46, 0.98, 0.36)
  chargeBall.visible = false
  bodyPivot.add(chargeBall)

  // Floating Label Sprite
  const labelCanvas = makeLabelTexture(name, { isSelf, isReal })
  const labelTex = new T.CanvasTexture(labelCanvas)
  labelTex.colorSpace = T.SRGBColorSpace
  const labelSprite = new T.Sprite(
    new T.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false })
  )
  labelSprite.scale.set(2.4, 0.9, 1)
  labelSprite.position.y = 2.38
  root.add(labelSprite)

  // Optional player glowing selection ring beneath feet
  if (isSelf) {
    const ring = new T.Mesh(
      new T.RingGeometry(0.68, 0.8, 32),
      new T.MeshBasicMaterial({ color: '#ffd978', side: T.DoubleSide, transparent: true, opacity: 0.82 })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    root.add(ring)
  }

  return {
    root,
    bodyPivot,
    armL,
    armR,
    legL,
    legR,
    scarfTail,
    chargeBall,
    labelSprite,
    setLabel(newName, emote = '') {
      const next = makeLabelTexture(newName, { isSelf, isReal, emote })
      labelSprite.material.map?.dispose()
      const tex = new T.CanvasTexture(next)
      tex.colorSpace = T.SRGBColorSpace
      labelSprite.material.map = tex
      labelSprite.material.needsUpdate = true
    },
  }
}

/** Builds a charming multi-stage snowman (complete with carrot nose, scarf, twig arms & top hat!) */
export function buildSnowmanMesh({ x, z, rBase = 0.88, rMid = 0.62, rHead = 0.44, scarfColor = '#d64550', hatColor = '#1f2937' }) {
  const root = new T.Group()
  root.position.set(x, 0, z)
  const tiltGroup = new T.Group()
  root.add(tiltGroup)

  const snowMat = new T.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.86, metalness: 0.02 })
  const coalMat = new T.MeshStandardMaterial({ color: '#1b2029', roughness: 0.7 })
  const carrotMat = new T.MeshStandardMaterial({ color: '#ee6f24', roughness: 0.65 })
  const scarfMat = new T.MeshStandardMaterial({ color: scarfColor, roughness: 0.75 })
  const woodMat = new T.MeshStandardMaterial({ color: '#5b3b24', roughness: 0.9 })
  const hatMat = new T.MeshStandardMaterial({ color: hatColor, roughness: 0.6 })

  // Shadow
  const sh = new T.Mesh(
    new T.CircleGeometry(rBase * 1.25, 22),
    new T.MeshBasicMaterial({ color: '#5e7da2', transparent: true, opacity: 0.3, depthWrite: false })
  )
  sh.rotation.x = -Math.PI / 2
  sh.position.y = 0.025
  root.add(sh)

  // 3 stacked snowballs
  const baseY = rBase * 0.82
  const baseBall = new T.Mesh(new T.SphereGeometry(rBase, 20, 18), snowMat)
  baseBall.position.y = baseY
  baseBall.castShadow = true
  baseBall.receiveShadow = true
  tiltGroup.add(baseBall)

  const midY = baseY + rBase * 0.82 + rMid * 0.66
  const midBall = new T.Mesh(new T.SphereGeometry(rMid, 18, 16), snowMat)
  midBall.position.y = midY
  midBall.castShadow = true
  tiltGroup.add(midBall)

  // Coal buttons
  for (let i = -1; i <= 1; i++) {
    const btn = new T.Mesh(new T.SphereGeometry(0.065, 8, 8), coalMat)
    btn.position.set(0, midY + i * 0.19, rMid * 0.92)
    tiltGroup.add(btn)
  }

  // Twig arms
  const armGeo = new T.CylinderGeometry(0.032, 0.045, 0.95, 6)
  const armL = new T.Mesh(armGeo, woodMat)
  armL.position.set(-rMid - 0.34, midY + 0.12, 0)
  armL.rotation.z = 1.05
  const armR = new T.Mesh(armGeo, woodMat)
  armR.position.set(rMid + 0.34, midY + 0.12, 0)
  armR.rotation.z = -1.05
  tiltGroup.add(armL, armR)

  // Scarf
  const scarf = new T.Mesh(new T.TorusGeometry(rMid * 0.72, 0.095, 10, 22), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = midY + rMid * 0.82
  const tail = new T.Mesh(new T.BoxGeometry(0.16, 0.45, 0.07), scarfMat)
  tail.position.set(rMid * 0.45, midY + rMid * 0.46, rMid * 0.48)
  tail.rotation.z = -0.2
  tiltGroup.add(scarf, tail)

  const headY = midY + rMid * 0.85 + rHead * 0.72
  const head = new T.Mesh(new T.SphereGeometry(rHead, 18, 16), snowMat)
  head.position.y = headY
  head.castShadow = true
  tiltGroup.add(head)

  // Carrot nose & coal eyes
  const nose = new T.Mesh(new T.ConeGeometry(0.075, 0.42, 10), carrotMat)
  nose.rotation.x = Math.PI / 2
  nose.position.set(0, headY - 0.01, rHead + 0.14)
  const eyeL = new T.Mesh(new T.SphereGeometry(0.052, 8, 8), coalMat)
  eyeL.position.set(-0.14, headY + 0.1, rHead * 0.88)
  const eyeR = new T.Mesh(new T.SphereGeometry(0.052, 8, 8), coalMat)
  eyeR.position.set(0.14, headY + 0.1, rHead * 0.88)
  tiltGroup.add(nose, eyeL, eyeR)

  // Top hat with crimson band
  const brim = new T.Mesh(new T.CylinderGeometry(rHead * 0.92, rHead * 0.92, 0.06, 18), hatMat)
  brim.position.y = headY + rHead * 0.82
  const crown = new T.Mesh(new T.CylinderGeometry(rHead * 0.56, rHead * 0.62, 0.48, 18), hatMat)
  crown.position.y = headY + rHead * 0.82 + 0.24
  const band = new T.Mesh(new T.CylinderGeometry(rHead * 0.605, rHead * 0.615, 0.09, 18), scarfMat)
  band.position.y = headY + rHead * 0.82 + 0.08
  tiltGroup.add(brim, crown, band)

  return { root, tiltGroup, wobble: 0 }
}

/** Cozy glowing storybook Nordic cottage with timber rafters, stone-capped chimney, mullioned windows, porch steps, snow skirt, red-bow wreath & warm doorstep PointLight */
export function buildCabinMesh({ x, z, rot, roof, wall }) {
  const g = new T.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rot

  const wallMat = new T.MeshStandardMaterial({ color: wall, roughness: 0.86 })
  const roofMat = new T.MeshStandardMaterial({ color: roof, roughness: 0.72 })
  const snowMat = new T.MeshStandardMaterial({ color: '#f4f9ff', roughness: 0.92 })
  const woodMat = new T.MeshStandardMaterial({ color: '#5c3420', roughness: 0.85 })
  const darkWoodMat = new T.MeshStandardMaterial({ color: '#422414', roughness: 0.84 })
  const stoneMat = new T.MeshStandardMaterial({ color: '#787e8a', roughness: 0.94 })
  const brickMat = new T.MeshStandardMaterial({ color: '#7d4d42', roughness: 0.9 })
  const winMat = new T.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#ffaa3d',
    emissiveIntensity: 1.55,
    roughness: 0.18,
  })
  const ribbonMat = new T.MeshStandardMaterial({ color: '#d43342', roughness: 0.45 })
  const brassMat = new T.MeshStandardMaterial({ color: '#f2cb6d', metalness: 0.75, roughness: 0.25 })

  const W = 5.0
  const H = 3.1
  const D = 4.2
  const halfW = W / 2
  const halfD = D / 2

  // Helper: framed glowing warm window with cross muntins & snow-topped sill
  const makeCrossWindow = (w = 1.0, h = 1.0) => {
    const wg = new T.Group()
    const glass = new T.Mesh(new T.BoxGeometry(w, h, 0.08), winMat)
    wg.add(glass)
    // Outer wood frame
    const ft = 0.09
    const fd = 0.13
    const topF = new T.Mesh(new T.BoxGeometry(w + ft * 2, ft, fd), darkWoodMat)
    topF.position.y = h / 2 + ft / 2
    const botF = new T.Mesh(new T.BoxGeometry(w + ft * 2.6, ft * 1.15, fd + 0.1), darkWoodMat)
    botF.position.set(0, -h / 2 - ft * 0.55, 0.04)
    const sillSnow = new T.Mesh(new T.BoxGeometry(w + ft * 2.2, 0.09, 0.18), snowMat)
    sillSnow.position.set(0, -h / 2 + 0.02, 0.1)
    const leftF = new T.Mesh(new T.BoxGeometry(ft, h + ft * 2, fd), darkWoodMat)
    leftF.position.x = -w / 2 - ft / 2
    const rightF = new T.Mesh(new T.BoxGeometry(ft, h + ft * 2, fd), darkWoodMat)
    rightF.position.x = w / 2 + ft / 2
    // Cross muntins
    const barV = new T.Mesh(new T.BoxGeometry(0.06, h, 0.11), darkWoodMat)
    barV.position.z = 0.02
    const barH = new T.Mesh(new T.BoxGeometry(w, 0.06, 0.11), darkWoodMat)
    barH.position.z = 0.02
    wg.add(topF, botF, sillSnow, leftF, rightF, barV, barH)
    return wg
  }

  // Stone foundation plinth
  const plinth = new T.Mesh(new T.BoxGeometry(W + 0.24, 0.34, D + 0.24), stoneMat)
  plinth.position.y = 0.17
  plinth.receiveShadow = true
  g.add(plinth)

  // Main cabin body
  const body = new T.Mesh(new T.BoxGeometry(W, H, D), wallMat)
  body.position.y = H / 2
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)

  // Corner timber posts & horizontal eave fascia beam
  const postGeo = new T.BoxGeometry(0.24, H + 0.08, 0.24)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new T.Mesh(postGeo, darkWoodMat)
      post.position.set(sx * halfW, H / 2, sz * halfD)
      post.castShadow = true
      g.add(post)
    }
  }

  // Gable triangular walls (front + back along Z)
  const gableShape = new T.Shape()
  const peakH = 2.25
  gableShape.moveTo(-halfW, 0)
  gableShape.lineTo(halfW, 0)
  gableShape.lineTo(0, peakH)
  gableShape.closePath()
  const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: D, bevelEnabled: false })
  gableGeo.translate(0, H, -halfD)
  const gableMesh = new T.Mesh(gableGeo, wallMat)
  gableMesh.castShadow = true
  gableMesh.receiveShadow = true
  g.add(gableMesh)

  // Sloped pitched timber roof eaves (left & right slabs) + thick snow blankets + angled rafters
  const overhangZ = 0.52
  const overhangX = 0.62
  const slopeRun = halfW + overhangX
  const slopeRise = (peakH / halfW) * slopeRun
  const slopeAng = Math.atan2(peakH, halfW)
  const slabLen = Math.hypot(slopeRun, slopeRise)
  const roofLenZ = D + overhangZ * 2

  for (const side of [-1, 1]) {
    const midX = side * (slopeRun * 0.5)
    const midY = H + peakH - slopeRise * 0.5

    // Main shingle roof slab
    const slab = new T.Mesh(new T.BoxGeometry(slabLen, 0.24, roofLenZ), roofMat)
    slab.position.set(midX, midY + 0.1, 0)
    slab.rotation.z = -side * slopeAng
    slab.castShadow = true
    slab.receiveShadow = true
    g.add(slab)

    // Fluffy thick snow cap blanket draped over slab
    const snowCap = new T.Mesh(new T.BoxGeometry(slabLen + 0.16, 0.26, roofLenZ + 0.18), snowMat)
    snowCap.position.set(midX, midY + 0.29, 0)
    snowCap.rotation.z = -side * slopeAng
    snowCap.receiveShadow = true
    g.add(snowCap)

    // Exposed angled timber gable bargeboards (front & back斜木梁屋檐)
    for (const fz of [-1, 1]) {
      const barge = new T.Mesh(new T.BoxGeometry(slabLen + 0.22, 0.22, 0.16), darkWoodMat)
      barge.position.set(midX, midY + 0.04, fz * (roofLenZ / 2 - 0.06))
      barge.rotation.z = -side * slopeAng
      g.add(barge)
    }

    // Exposed angled rafter tails peeking along the side eaves
    for (let r = -2; r <= 2; r++) {
      const rafter = new T.Mesh(new T.BoxGeometry(0.75, 0.14, 0.14), woodMat)
      rafter.position.set(side * (halfW + 0.24), H - 0.22, r * 0.96)
      rafter.rotation.z = -side * slopeAng
      g.add(rafter)
    }
  }

  // Timber ridge beam running front-to-back
  const ridge = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, roofLenZ + 0.22, 8), darkWoodMat)
  ridge.rotation.x = Math.PI / 2
  ridge.position.set(0, H + peakH + 0.16, 0)
  g.add(ridge)
  const ridgeSnow = new T.Mesh(new T.CapsuleGeometry(0.18, roofLenZ - 0.1, 6, 8), snowMat)
  ridgeSnow.rotation.x = Math.PI / 2
  ridgeSnow.position.set(0, H + peakH + 0.36, 0)
  g.add(ridgeSnow)

  // Stone-capped brick chimney
  const chim = new T.Group()
  chim.position.set(1.42, 4.15, -0.78)
  const chimBody = new T.Mesh(new T.BoxGeometry(0.84, 1.9, 0.84), brickMat)
  chimBody.castShadow = true
  const chimBand = new T.Mesh(new T.BoxGeometry(0.96, 0.16, 0.96), stoneMat)
  chimBand.position.y = 0.68
  const chimCap = new T.Mesh(new T.BoxGeometry(1.12, 0.22, 1.12), stoneMat)
  chimCap.position.y = 0.96
  const chimSnow = new T.Mesh(new T.BoxGeometry(1.06, 0.12, 1.06), snowMat)
  chimSnow.position.y = 1.11
  const flue = new T.Mesh(new T.CylinderGeometry(0.18, 0.21, 0.28, 10), new T.MeshStandardMaterial({ color: '#454852', roughness: 0.85 }))
  flue.position.y = 1.16
  chim.add(chimBody, chimBand, chimCap, chimSnow, flue)
  g.add(chim)

  // Warm wooden front door + casing + doorknob
  const doorFrame = new T.Mesh(new T.BoxGeometry(1.3, 1.96, 0.16), darkWoodMat)
  doorFrame.position.set(0, 1.06, halfD + 0.03)
  const door = new T.Mesh(new T.BoxGeometry(1.06, 1.8, 0.14), woodMat)
  door.position.set(0, 1.0, halfD + 0.06)
  const knob = new T.Mesh(new T.SphereGeometry(0.06, 8, 8), brassMat)
  knob.position.set(0.36, 0.94, halfD + 0.16)
  g.add(doorFrame, door, knob)

  // Festive evergreen wreath with plump RED BOW on the front door!
  const wreath = new T.Group()
  wreath.position.set(0, 1.38, halfD + 0.17)
  const wreathRing = new T.Mesh(
    new T.TorusGeometry(0.28, 0.085, 8, 18),
    new T.MeshStandardMaterial({ color: '#1f6f4d', roughness: 0.82 })
  )
  wreath.add(wreathRing)
  // Red berries
  const berryGeo = new T.SphereGeometry(0.042, 6, 6)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4
    const berry = new T.Mesh(berryGeo, ribbonMat)
    berry.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.075)
    wreath.add(berry)
  }
  // Red bow at bottom of wreath
  const bowKnot = new T.Mesh(new T.SphereGeometry(0.065, 8, 8), ribbonMat)
  bowKnot.position.set(0, 0.26, 0.095)
  const loopL = new T.Mesh(new T.BoxGeometry(0.18, 0.1, 0.05), ribbonMat)
  loopL.position.set(-0.11, 0.29, 0.085)
  loopL.rotation.z = 0.35
  const loopR = new T.Mesh(new T.BoxGeometry(0.18, 0.1, 0.05), ribbonMat)
  loopR.position.set(0.11, 0.29, 0.085)
  loopR.rotation.z = -0.35
  const tailL = new T.Mesh(new T.BoxGeometry(0.065, 0.2, 0.03), ribbonMat)
  tailL.position.set(-0.07, 0.15, 0.08)
  tailL.rotation.z = 0.22
  const tailR = new T.Mesh(new T.BoxGeometry(0.065, 0.2, 0.03), ribbonMat)
  tailR.position.set(0.07, 0.15, 0.08)
  tailR.rotation.z = -0.22
  wreath.add(bowKnot, loopL, loopR, tailL, tailR)
  g.add(wreath)

  // Small pitched porch canopy awning + warm hanging porch lantern
  const canopy = new T.Mesh(new T.BoxGeometry(1.9, 0.14, 0.92), roofMat)
  canopy.position.set(0, 2.24, halfD + 0.44)
  canopy.rotation.x = 0.26
  const canopySnow = new T.Mesh(new T.BoxGeometry(1.96, 0.14, 0.98), snowMat)
  canopySnow.position.set(0, 2.34, halfD + 0.44)
  canopySnow.rotation.x = 0.26
  for (const sx of [-0.74, 0.74]) {
    const bracket = new T.Mesh(new T.BoxGeometry(0.12, 0.56, 0.12), darkWoodMat)
    bracket.position.set(sx, 2.0, halfD + 0.34)
    bracket.rotation.x = 0.68
    g.add(bracket)
  }
  const porchLantern = new T.Mesh(
    new T.SphereGeometry(0.13, 10, 8),
    new T.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffbc47', emissiveIntensity: 2.2 })
  )
  porchLantern.position.set(0.84, 1.98, halfD + 0.62)
  g.add(canopy, canopySnow, porchLantern)

  // Warm wooden doorstep porch & two steps (门槛木阶)
  const stepTop = new T.Mesh(new T.BoxGeometry(1.88, 0.22, 0.88), woodMat)
  stepTop.position.set(0, 0.11, halfD + 0.44)
  stepTop.receiveShadow = true
  stepTop.castShadow = true
  const stepLow = new T.Mesh(new T.BoxGeometry(1.72, 0.11, 0.46), darkWoodMat)
  stepLow.position.set(0, 0.055, halfD + 1.06)
  stepLow.receiveShadow = true
  g.add(stepTop, stepLow)

  // Two short porch posts with snow caps
  for (const sx of [-0.88, 0.88]) {
    const p = new T.Mesh(new T.BoxGeometry(0.12, 0.56, 0.12), darkWoodMat)
    p.position.set(sx, 0.28, halfD + 0.82)
    const cap = new T.Mesh(new T.SphereGeometry(0.085, 8, 6), snowMat)
    cap.scale.set(1, 0.65, 1)
    cap.position.set(sx, 0.58, halfD + 0.82)
    g.add(p, cap)
  }

  // Glowing front windows + gable attic window + BOTH side small warm windows!
  const wFrontL = makeCrossWindow(0.95, 0.96)
  wFrontL.position.set(-1.55, 1.65, halfD + 0.03)
  const wFrontR = makeCrossWindow(0.95, 0.96)
  wFrontR.position.set(1.55, 1.65, halfD + 0.03)
  const wAttic = makeCrossWindow(0.72, 0.72)
  wAttic.position.set(0, H + 0.82, halfD + 0.03)
  const wSideR = makeCrossWindow(1.08, 0.92)
  wSideR.rotation.y = Math.PI / 2
  wSideR.position.set(halfW + 0.03, 1.68, 0)
  const wSideL = makeCrossWindow(1.08, 0.92)
  wSideL.rotation.y = -Math.PI / 2
  wSideL.position.set(-halfW - 0.03, 1.68, 0)
  const wBack = makeCrossWindow(1.02, 0.92)
  wBack.rotation.y = Math.PI
  wBack.position.set(0, 1.68, -halfD - 0.03)
  g.add(wFrontL, wFrontR, wAttic, wSideR, wSideL, wBack)

  // Soft snowdrift skirt around cabin base (leaving front steps open!)
  const skirtGeo = new T.SphereGeometry(1, 10, 8)
  const skirtDrifts = [
    [-2.5, 1.5, 0.95, 0.28, 1.1],
    [-2.0, 2.25, 0.95, 0.24, 0.55],
    [2.5, 1.5, 0.95, 0.28, 1.1],
    [2.0, 2.25, 0.95, 0.24, 0.55],
    [-2.62, -0.35, 0.85, 0.3, 1.35],
    [2.62, -0.35, 0.85, 0.3, 1.35],
    [-2.4, -2.0, 1.05, 0.32, 0.92],
    [2.4, -2.0, 1.05, 0.32, 0.92],
    [-0.95, -2.28, 1.2, 0.26, 0.6],
    [1.15, -2.28, 1.25, 0.28, 0.62],
  ]
  for (const [dx, dz, sx, sy, sz] of skirtDrifts) {
    const d = new T.Mesh(skirtGeo, snowMat)
    d.scale.set(sx, sy, sz)
    d.position.set(dx, sy * 0.25, dz)
    d.receiveShadow = true
    g.add(d)
  }

  // Warm orange-amber light spilling out across the front doorstep snow
  const pool = new T.PointLight('#ffb962', 13, 14, 1.55)
  pool.position.set(0, 2.3, halfD + 1.35)
  g.add(pool)
  return g
}

/** Lush tiered Christmas tree centerpiece for the village plaza */
export function buildPlazaChristmasTree() {
  const g = new T.Group()
  const trunk = new T.Mesh(
    new T.CylinderGeometry(0.38, 0.55, 1.8, 12),
    new T.MeshStandardMaterial({ color: '#593722', roughness: 0.92 })
  )
  trunk.position.y = 0.9
  g.add(trunk)

  const greenMat = new T.MeshStandardMaterial({ color: '#1b5f46', roughness: 0.82 })
  const snowMat = new T.MeshStandardMaterial({ color: '#f2f8ff', roughness: 0.9 })
  const tiers = [
    { r: 3.1, h: 2.6, y: 2.4 },
    { r: 2.45, h: 2.4, y: 4.1 },
    { r: 1.85, h: 2.2, y: 5.7 },
    { r: 1.25, h: 1.9, y: 7.1 },
    { r: 0.72, h: 1.5, y: 8.3 },
  ]
  tiers.forEach((tr) => {
    const cone = new T.Mesh(new T.ConeGeometry(tr.r, tr.h, 12), greenMat)
    cone.position.y = tr.y
    cone.castShadow = true
    g.add(cone)
    const rim = new T.Mesh(new T.TorusGeometry(tr.r * 0.84, 0.14, 8, 22), snowMat)
    rim.rotation.x = Math.PI / 2
    rim.position.y = tr.y - tr.h * 0.36
    g.add(rim)
  })

  // Twinkling fairy light bulbs & baubles spiraling up!
  const colors = ['#ffe18a', '#ff6472', '#82e4ff', '#ffd068', '#ffffff']
  const bulbGeo = new T.SphereGeometry(0.14, 10, 10)
  for (let i = 0; i < 48; i++) {
    const t = i / 47
    const y = 1.6 + t * 6.9
    const r = 3.05 * (1 - t * 0.84) + 0.08
    const ang = t * Math.PI * 2 * 4.5
    const col = colors[i % colors.length]
    const b = new T.Mesh(
      bulbGeo,
      new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 0.2 })
    )
    b.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r)
    g.add(b)
  }

  // Golden star topper
  const star = new T.Mesh(
    new T.OctahedronGeometry(0.58, 0),
    new T.MeshStandardMaterial({ color: '#ffe594', emissive: '#ffcf5c', emissiveIntensity: 2.0, metalness: 0.7, roughness: 0.2 })
  )
  star.position.y = 9.45
  g.add(star)

  // Warm plaza glow pool
  const glow = new T.PointLight('#ffd98a', 26, 22, 1.5)
  glow.position.set(0, 4.2, 0)
  g.add(glow)

  // Ring of colorful wrapped gifts at base
  const giftCols = ['#c83846', '#217558', '#e6b74e', '#4c7cc4', '#d86e92']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const d = 2.05 + (i % 2) * 0.65
    const s = 0.55 + (i % 3) * 0.16
    const box = new T.Mesh(
      new T.BoxGeometry(s, s * 0.82, s),
      new T.MeshStandardMaterial({ color: giftCols[i % giftCols.length], roughness: 0.45 })
    )
    box.position.set(Math.cos(a) * d, s * 0.41, Math.sin(a) * d)
    box.rotation.y = i * 0.7
    box.castShadow = true
    g.add(box)
  }

  return { group: g, star }
}

/** Simple charming snowy pine tree for perimeter forest */
export function buildPineMesh(scale = 1) {
  const g = new T.Group()
  const trunk = new T.Mesh(
    new T.CylinderGeometry(0.18, 0.24, 1.1, 7),
    new T.MeshStandardMaterial({ color: '#5b3c25', roughness: 0.9 })
  )
  trunk.position.y = 0.55
  const mat = new T.MeshStandardMaterial({ color: '#1f5e4b', roughness: 0.85 })
  const snow = new T.MeshStandardMaterial({ color: '#f1f7ff', roughness: 0.9 })
  const c1 = new T.Mesh(new T.ConeGeometry(1.45, 2.2, 8), mat)
  c1.position.y = 1.9
  c1.castShadow = true
  const c2 = new T.Mesh(new T.ConeGeometry(1.05, 1.9, 8), mat)
  c2.position.y = 3.2
  const cap = new T.Mesh(new T.ConeGeometry(0.62, 0.9, 8), snow)
  cap.position.y = 4.1
  g.add(trunk, c1, c2, cap)
  g.scale.setScalar(scale)
  return g
}

/** Warm wooden winter lamp post */
export function buildLampMesh(x, z) {
  const g = new T.Group()
  g.position.set(x, 0, z)
  const pole = new T.Mesh(
    new T.CylinderGeometry(0.08, 0.11, 3.6, 8),
    new T.MeshStandardMaterial({ color: '#2b3342', metalness: 0.4, roughness: 0.6 })
  )
  pole.position.y = 1.8
  const lantern = new T.Mesh(
    new T.SphereGeometry(0.28, 12, 10),
    new T.MeshStandardMaterial({ color: '#fff3cc', emissive: '#ffca6b', emissiveIntensity: 1.9 })
  )
  lantern.position.y = 3.65
  const cap = new T.Mesh(
    new T.ConeGeometry(0.36, 0.25, 8),
    new T.MeshStandardMaterial({ color: '#2b3342', roughness: 0.6 })
  )
  cap.position.y = 3.92
  g.add(pole, lantern, cap)
  return g
}
